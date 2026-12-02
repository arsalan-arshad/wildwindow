import Constants from 'expo-constants';

/**
 * Google OAuth **web** client ID (public identifier, not a secret) from
 * Firebase Console -> Authentication -> Google -> Web SDK configuration.
 * Required on Android to receive an ID token; optional on iOS.
 */
export function readGoogleWebClientId(): string | undefined {
  const fromEnv = process.env['EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID'];
  if (typeof fromEnv === 'string' && fromEnv.trim().length > 0) {
    return fromEnv.trim();
  }

  const extra = Constants.expoConfig?.extra;
  if (extra !== undefined && typeof extra === 'object' && extra !== null) {
    const value = extra['googleWebClientId'];
    if (typeof value === 'string' && value.trim().length > 0) {
      return value.trim();
    }
  }

  return undefined;
}
