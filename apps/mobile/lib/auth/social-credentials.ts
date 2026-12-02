import { Platform } from 'react-native';

import { readGoogleWebClientId } from '@/lib/auth/google-config';
import { AuthClientError, type SocialProvider } from '@/lib/auth/types';

/** Provider ID token handed to Firebase `signInWithCredential`. */
export type SocialTokens = {
  readonly idToken: string;
  /** Apple only: the un-hashed nonce whose SHA-256 was sent to Apple. */
  readonly rawNonce?: string;
};

export type SocialTokenSource = Record<SocialProvider, () => Promise<SocialTokens>> & {
  /** Optional override (tests); defaults to {@link requestAppleRevocationCredential}. */
  readonly appleRevocation?: () => Promise<AppleRevocationCredential>;
};

/** Apple is iOS-only (App Store guideline 4.8); Google runs on iOS and Android. */
export function socialProvidersForPlatform(os: string = Platform.OS): readonly SocialProvider[] {
  if (os === 'ios') {
    return ['apple', 'google'];
  }
  if (os === 'android') {
    return ['google'];
  }
  return [];
}

function errorCodeOf(error: unknown): string | undefined {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = (error as { code: unknown }).code;
    return typeof code === 'string' ? code : undefined;
  }
  return undefined;
}

function randomNonce(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Native modules are loaded lazily so Expo Go (which does not bundle them)
 * and web still boot (Metro evaluates `require` only when called); the user sees `provider_unavailable` instead of a crash.
 */
function loadNative<T>(load: () => T): T {
  try {
    return load();
  } catch {
    throw new AuthClientError('provider_unavailable');
  }
}

export async function requestAppleTokens(): Promise<SocialTokens> {
  const AppleAuthentication = loadNative(
    () => require('expo-apple-authentication') as typeof import('expo-apple-authentication'),
  );
  const Crypto = loadNative(() => require('expo-crypto') as typeof import('expo-crypto'));

  let available = false;
  try {
    available = await AppleAuthentication.isAvailableAsync();
  } catch {
    available = false;
  }
  if (!available) {
    throw new AuthClientError('provider_unavailable');
  }

  const rawNonce = randomNonce(Crypto.getRandomBytes(32));
  const hashedNonce = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce);

  try {
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
      nonce: hashedNonce,
    });
    if (credential.identityToken === null) {
      throw new AuthClientError('unknown');
    }
    return { idToken: credential.identityToken, rawNonce };
  } catch (error: unknown) {
    if (error instanceof AuthClientError) {
      throw error;
    }
    if (errorCodeOf(error) === 'ERR_REQUEST_CANCELED') {
      throw new AuthClientError('cancelled');
    }
    throw new AuthClientError('unknown');
  }
}

export type AppleRevocationCredential = {
  readonly authorizationCode: string;
  /** Apple's stable user identifier (`sub`), compared with the Firebase Apple provider uid. */
  readonly appleUserId: string;
};

/** Fresh Apple prompt used only to revoke the token on account delete. */
export async function requestAppleRevocationCredential(): Promise<AppleRevocationCredential> {
  const AppleAuthentication = loadNative(
    () => require('expo-apple-authentication') as typeof import('expo-apple-authentication'),
  );

  let available = false;
  try {
    available = await AppleAuthentication.isAvailableAsync();
  } catch {
    available = false;
  }
  if (!available) {
    throw new AuthClientError('provider_unavailable');
  }

  try {
    const credential = await AppleAuthentication.signInAsync({ requestedScopes: [] });
    if (credential.authorizationCode === null) {
      throw new AuthClientError('unknown');
    }
    return { authorizationCode: credential.authorizationCode, appleUserId: credential.user };
  } catch (error: unknown) {
    if (error instanceof AuthClientError) {
      throw error;
    }
    if (errorCodeOf(error) === 'ERR_REQUEST_CANCELED') {
      throw new AuthClientError('cancelled');
    }
    throw new AuthClientError('unknown');
  }
}

/**
 * Authorization code to revoke for the signed-in user, or null when no Apple provider is linked.
 * Rejects a different Apple ID than the one linked so we never revoke someone else's token.
 */
export async function appleRevocationCodeFor(
  providers: ReadonlyArray<{ readonly providerId: string; readonly uid: string }>,
  request: () => Promise<AppleRevocationCredential> = requestAppleRevocationCredential,
): Promise<string | null> {
  const appleProvider = providers.find((info) => info.providerId === 'apple.com');
  if (appleProvider === undefined) {
    return null;
  }
  const credential = await request();
  if (credential.appleUserId !== appleProvider.uid) {
    throw new AuthClientError('apple_account_mismatch');
  }
  return credential.authorizationCode;
}

export async function requestGoogleTokens(): Promise<SocialTokens> {
  const { GoogleSignin, statusCodes } = loadNative(
    () =>
      require('@react-native-google-signin/google-signin') as typeof import('@react-native-google-signin/google-signin'),
  );

  const webClientId = readGoogleWebClientId();
  if (webClientId === undefined && Platform.OS === 'android') {
    throw new AuthClientError('provider_not_configured');
  }

  try {
    GoogleSignin.configure(webClientId === undefined ? {} : { webClientId });
    if (Platform.OS === 'android') {
      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    }
    const response = await GoogleSignin.signIn();
    if (response.type === 'cancelled') {
      throw new AuthClientError('cancelled');
    }
    const idToken = response.data.idToken;
    if (idToken === null) {
      throw new AuthClientError('provider_not_configured');
    }
    return { idToken };
  } catch (error: unknown) {
    if (error instanceof AuthClientError) {
      throw error;
    }
    const code = errorCodeOf(error);
    if (code === statusCodes.SIGN_IN_CANCELLED) {
      throw new AuthClientError('cancelled');
    }
    if (code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
      throw new AuthClientError('provider_unavailable');
    }
    throw new AuthClientError('unknown');
  }
}

export const nativeSocialTokenSource: SocialTokenSource = {
  apple: requestAppleTokens,
  google: requestGoogleTokens,
};
