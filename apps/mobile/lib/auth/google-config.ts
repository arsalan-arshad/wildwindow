import Constants from 'expo-constants';
import { Platform } from 'react-native';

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

let androidWebClientIdWarned = false;

/**
 * Dev-only sanity check: Android Google sign-in needs the web client ID in the
 * JS bundle. Warn once when it is missing so the failure is obvious before tap.
 */
export function warnIfAndroidGoogleWebClientIdMissing(): void {
  if (typeof __DEV__ === 'undefined' || !__DEV__) {
    return;
  }
  if (Platform.OS !== 'android') {
    return;
  }
  if (readGoogleWebClientId() !== undefined) {
    return;
  }
  if (androidWebClientIdWarned) {
    return;
  }
  androidWebClientIdWarned = true;
  console.warn('EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID is empty: Android Google sign-in will fail');
}

/** Test helper — reset the once-flag between cases. */
export function resetAndroidGoogleWebClientIdWarningForTests(): void {
  androidWebClientIdWarned = false;
}
