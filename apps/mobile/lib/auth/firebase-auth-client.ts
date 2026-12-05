import { getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import * as firebaseAuth from 'firebase/auth';
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  getAuth,
  initializeAuth,
  OAuthProvider,
  onAuthStateChanged,
  signInWithCredential,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  type Auth,
  type Persistence,
  type User,
} from 'firebase/auth';
import { Platform } from 'react-native';

import { readFirebaseWebConfig } from '@/lib/auth/firebase-config';
import { mapFirebaseAuthError } from '@/lib/auth/map-firebase-error';
import {
  appleRevocationCodeFor,
  nativeSocialTokenSource,
  requestAppleRevocationCredential,
  socialProvidersForPlatform,
  type SocialTokenSource,
} from '@/lib/auth/social-credentials';
import { AuthClientError, type AuthClient, type AuthUser } from '@/lib/auth/types';
import { deviceStorage } from '@/lib/device-storage';
import { addAuthFailureBreadcrumb, captureException } from '@/lib/sentry';

type AsyncStorageLike = {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
};

type ReactNativeAuthExtras = {
  getReactNativePersistence?: (storage: AsyncStorageLike) => Persistence;
};

function toAuthUser(user: User): AuthUser {
  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
  };
}

function getOrInitApp(): FirebaseApp | null {
  const config = readFirebaseWebConfig();
  if (config === null) {
    return null;
  }

  const existing = getApps()[0];
  if (existing !== undefined) {
    return existing;
  }

  return initializeApp({
    apiKey: config.apiKey,
    authDomain: config.authDomain,
    projectId: config.projectId,
    appId: config.appId,
    ...(config.storageBucket !== undefined ? { storageBucket: config.storageBucket } : {}),
    ...(config.messagingSenderId !== undefined
      ? { messagingSenderId: config.messagingSenderId }
      : {}),
    ...(config.measurementId !== undefined ? { measurementId: config.measurementId } : {}),
  });
}

/**
 * Metro resolves the React Native Firebase Auth entry (with
 * `getReactNativePersistence`). Node/Jest resolve the browser/node entry
 * without it — we fall back to default persistence for tests and web.
 */
function readReactNativePersistenceFactory():
  ((storage: AsyncStorageLike) => Persistence) | undefined {
  const extras = firebaseAuth as unknown as ReactNativeAuthExtras;
  const factory = extras.getReactNativePersistence;
  return typeof factory === 'function' ? factory : undefined;
}

function getOrInitAuth(app: FirebaseApp): Auth {
  if (Platform.OS === 'web') {
    return getAuth(app);
  }

  const factory = readReactNativePersistenceFactory();
  if (factory === undefined) {
    return getAuth(app);
  }

  try {
    return initializeAuth(app, {
      persistence: factory(deviceStorage),
    });
  } catch {
    // Hot reload / second call: auth already initialized on this app.
    return getAuth(app);
  }
}

function isFirebaseCode(error: unknown, code: string): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code: unknown }).code === code
  );
}

let cachedClient: AuthClient | null | undefined;

/**
 * Firebase JS Auth client (email/password). Returns null when
 * `EXPO_PUBLIC_FIREBASE_CONFIG` is missing or invalid.
 */
export function createFirebaseAuthClient(
  tokenSource: SocialTokenSource = nativeSocialTokenSource,
): AuthClient | null {
  const app = getOrInitApp();
  if (app === null) {
    return null;
  }

  const auth = getOrInitAuth(app);

  const client: AuthClient = {
    configured: true,

    subscribe(listener) {
      return onAuthStateChanged(auth, (user) => {
        listener(user === null ? null : toAuthUser(user));
      });
    },

    async getIdToken() {
      const user = auth.currentUser;
      if (user === null) {
        return undefined;
      }
      try {
        return await user.getIdToken();
      } catch (error: unknown) {
        throw mapFirebaseAuthError(error);
      }
    },

    async signInWithEmailPassword(email, password) {
      try {
        const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
        return toAuthUser(credential.user);
      } catch (error: unknown) {
        throw mapFirebaseAuthError(error);
      }
    },

    async createAccountWithEmailPassword(email, password) {
      try {
        const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
        return toAuthUser(credential.user);
      } catch (error: unknown) {
        throw mapFirebaseAuthError(error);
      }
    },

    socialProviders: socialProvidersForPlatform(),

    async signInWithProvider(provider) {
      const reportFailure = (
        mapped: AuthClientError,
        stage: 'native' | 'firebase',
      ): AuthClientError => {
        if (mapped.code !== 'cancelled') {
          addAuthFailureBreadcrumb({
            code: mapped.code,
            ...(mapped.detailCode !== undefined ? { detailCode: mapped.detailCode } : {}),
          });
          captureException(mapped, {
            provider,
            stage,
            authErrorCode: mapped.code,
            ...(mapped.detailCode !== undefined ? { detailCode: mapped.detailCode } : {}),
          });
        }
        return mapped;
      };

      let tokens;
      try {
        tokens = await tokenSource[provider]();
      } catch (error: unknown) {
        const mapped =
          error instanceof AuthClientError
            ? error
            : new AuthClientError('unknown', undefined, `${provider}:unknown`);
        throw reportFailure(mapped, 'native');
      }

      try {
        const credential =
          provider === 'apple'
            ? new OAuthProvider('apple.com').credential({
                idToken: tokens.idToken,
                ...(tokens.rawNonce !== undefined ? { rawNonce: tokens.rawNonce } : {}),
              })
            : GoogleAuthProvider.credential(tokens.idToken);
        const result = await signInWithCredential(auth, credential);
        return toAuthUser(result.user);
      } catch (error: unknown) {
        if (isFirebaseCode(error, 'auth/operation-not-allowed')) {
          throw reportFailure(
            new AuthClientError(
              'provider_not_configured',
              undefined,
              'firebase:auth/operation-not-allowed',
            ),
            'firebase',
          );
        }
        if (isFirebaseCode(error, 'auth/invalid-credential')) {
          throw reportFailure(
            new AuthClientError(
              'provider_not_configured',
              undefined,
              'firebase:auth/invalid-credential',
            ),
            'firebase',
          );
        }
        throw reportFailure(mapFirebaseAuthError(error), 'firebase');
      }
    },

    async getAppleRevocationCode() {
      return appleRevocationCodeFor(
        auth.currentUser?.providerData ?? [],
        tokenSource.appleRevocation ?? requestAppleRevocationCredential,
      );
    },

    async signOut() {
      try {
        await firebaseSignOut(auth);
      } catch (error: unknown) {
        throw mapFirebaseAuthError(error);
      }
    },
  };

  return client;
}

/** Singleton for the app; tests inject their own via AuthProvider. */
export function getDefaultAuthClient(): AuthClient | null {
  if (cachedClient !== undefined) {
    return cachedClient;
  }
  cachedClient = createFirebaseAuthClient();
  return cachedClient;
}

/** Test helper to clear the singleton between suites. */
export function resetDefaultAuthClientForTests(): void {
  cachedClient = undefined;
}

export function unavailableAuthClient(): AuthClient {
  return {
    configured: false,
    subscribe(listener) {
      listener(null);
      return () => undefined;
    },
    async getIdToken() {
      return undefined;
    },
    async signInWithEmailPassword() {
      throw new AuthClientError('not_configured');
    },
    async createAccountWithEmailPassword() {
      throw new AuthClientError('not_configured');
    },
    socialProviders: [],
    async signInWithProvider() {
      throw new AuthClientError('not_configured');
    },
    async getAppleRevocationCode() {
      return null;
    },
    async signOut() {
      return;
    },
  };
}
