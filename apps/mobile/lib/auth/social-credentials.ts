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
    if (typeof code === 'string') {
      return code;
    }
    if (typeof code === 'number' && Number.isFinite(code)) {
      return String(code);
    }
  }
  return undefined;
}

/**
 * Android Google Play Services / GoogleSignInStatusCodes numeric codes
 * returned by `@react-native-google-signin/google-signin` on Android.
 * See `CommonStatusCodes` and `GoogleSignInStatusCodes`.
 */
const GOOGLE_ANDROID_CODE = {
  NETWORK_ERROR: '7',
  DEVELOPER_ERROR: '10',
  TIMEOUT: '15',
  SIGN_IN_FAILED: '12500',
  SIGN_IN_CANCELLED: '12501',
} as const;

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
      throw new AuthClientError('unknown', undefined, 'apple:no_identity_token');
    }
    return { idToken: credential.identityToken, rawNonce };
  } catch (error: unknown) {
    if (error instanceof AuthClientError) {
      throw error;
    }
    const code = errorCodeOf(error);
    if (code === 'ERR_REQUEST_CANCELED') {
      throw new AuthClientError('cancelled');
    }
    throw new AuthClientError(
      'unknown',
      undefined,
      code !== undefined ? `apple:${code}` : 'apple:unknown',
    );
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
      throw new AuthClientError('unknown', undefined, 'apple:no_auth_code');
    }
    return { authorizationCode: credential.authorizationCode, appleUserId: credential.user };
  } catch (error: unknown) {
    if (error instanceof AuthClientError) {
      throw error;
    }
    const code = errorCodeOf(error);
    if (code === 'ERR_REQUEST_CANCELED') {
      throw new AuthClientError('cancelled');
    }
    throw new AuthClientError(
      'unknown',
      undefined,
      code !== undefined ? `apple:${code}` : 'apple:unknown',
    );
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
    throw new AuthClientError('provider_not_configured', undefined, 'google:missing_web_client_id');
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
    if (idToken === null || idToken === undefined || idToken.trim().length === 0) {
      throw new AuthClientError('provider_not_configured', undefined, 'google:no_id_token');
    }
    return { idToken };
  } catch (error: unknown) {
    if (error instanceof AuthClientError) {
      throw error;
    }
    const code = errorCodeOf(error);
    const detailCode = code !== undefined ? `google:${code}` : 'google:unknown';
    if (code === statusCodes.SIGN_IN_CANCELLED || code === GOOGLE_ANDROID_CODE.SIGN_IN_CANCELLED) {
      throw new AuthClientError('cancelled');
    }
    if (code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
      throw new AuthClientError('provider_unavailable', undefined, detailCode);
    }
    if (code === GOOGLE_ANDROID_CODE.NETWORK_ERROR || code === GOOGLE_ANDROID_CODE.TIMEOUT) {
      throw new AuthClientError('network', undefined, detailCode);
    }
    if (
      code === GOOGLE_ANDROID_CODE.DEVELOPER_ERROR ||
      code === GOOGLE_ANDROID_CODE.SIGN_IN_FAILED
    ) {
      throw new AuthClientError('provider_not_configured', undefined, detailCode);
    }
    throw new AuthClientError('unknown', undefined, detailCode);
  }
}

export const nativeSocialTokenSource: SocialTokenSource = {
  apple: requestAppleTokens,
  google: requestGoogleTokens,
};
