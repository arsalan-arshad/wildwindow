import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * Expo / EAS project linkage (expo.dev). Safe to commit — not a secret.
 * Matches local `eas init`: owner + slug + extra.eas.projectId (see docs/EAS.md).
 */
const EAS_PROJECT_ID = '36e6ca10-4761-4338-b057-bee2208b142b';
const EAS_OWNER = 'arsalandev';

/**
 * Native Firebase config paths (T6.7 / T9.6).
 * Local: drop real files at these paths under apps/mobile/ (gitignored).
 * EAS cloud: upload as file env vars; Expo injects absolute paths into these names.
 * See docs/EAS.md and apps/mobile/README.md.
 */
const androidGoogleServicesFile = process.env['GOOGLE_SERVICES_JSON'] ?? './google-services.json';
const iosGoogleServicesFile = process.env['GOOGLE_SERVICES_PLIST'] ?? './GoogleService-Info.plist';

/**
 * Maps SDK for Android key (WPO-134). Public client key — still restrict it by
 * package + SHA-1 in Google Cloud. Empty when unset so local config and Expo Go
 * evaluate without maps. Preview and production EAS builds must set it, then
 * ship a new Android binary: OTA cannot add AndroidManifest meta-data.
 * Not copied into `extra` (that would inline it into the JS bundle).
 * See docs/EAS.md.
 */
const androidGoogleMapsApiKey = process.env['EXPO_PUBLIC_GOOGLE_MAPS_API_KEY']?.trim() ?? '';

/**
 * Live production API (Railway). Public origin, not a secret; mirrors docs/RAILWAY.md.
 * Preview and production EAS builds must resolve to an https API — see `resolveApiUrl`.
 */
const apiFromEnv = process.env['EXPO_PUBLIC_API_URL']?.trim();
const easBuildProfile = process.env['EAS_BUILD_PROFILE'];
const isStoreBinaryProfile = easBuildProfile === 'preview' || easBuildProfile === 'production';

function resolveApiUrl(): string {
  const url = apiFromEnv !== undefined && apiFromEnv !== '' ? apiFromEnv : undefined;
  if (isStoreBinaryProfile && (url === undefined || !url.startsWith('https://'))) {
    throw new Error(
      `EAS profile "${easBuildProfile}" needs EXPO_PUBLIC_API_URL to be an https URL (set in eas.json env or the EAS dashboard). See docs/EAS.md.`,
    );
  }
  return url ?? 'http://localhost:3001';
}

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'WildWindow',
  slug: 'wildwindow',
  owner: EAS_OWNER,
  version: '0.1.0',
  orientation: 'portrait',
  scheme: 'wildwindow',
  userInterfaceStyle: 'automatic',
  icon: './assets/images/icon.png',
  runtimeVersion: {
    policy: 'appVersion',
  },
  updates: {
    url: `https://u.expo.dev/${EAS_PROJECT_ID}`,
  },
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'studio.arsalandev.wildwindow',
    // Sign in with Apple capability (EAS syncs it to the App ID). Required while Google sign-in is offered.
    usesAppleSignIn: true,
    googleServicesFile: iosGoogleServicesFile,
    infoPlist: {
      // Only standard HTTPS/TLS (exempt); avoids the export-compliance prompt on every upload.
      ITSAppUsesNonExemptEncryption: false,
      NSLocationWhenInUseUsageDescription:
        'WildWindow uses your location only to snap to a coarse area cell on this device. Exact coordinates are never stored or sent.',
    },
  },
  android: {
    adaptiveIcon: {
      foregroundImage: './assets/images/android-icon-foreground.png',
      backgroundImage: './assets/images/android-icon-background.png',
      // Cream-mist brand canvas (assets/README.md); keep in sync with icon PNGs.
      backgroundColor: '#F4F7F5',
    },
    package: 'studio.arsalandev.wildwindow',
    googleServicesFile: androidGoogleServicesFile,
    permissions: ['ACCESS_COARSE_LOCATION', 'ACCESS_FINE_LOCATION'],
    // Library-only photo picks and no audio: keep the Play permission list minimal.
    blockedPermissions: [
      'android.permission.RECORD_AUDIO',
      'android.permission.CAMERA',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
      'android.permission.SYSTEM_ALERT_WINDOW',
    ],
    allowBackup: false,
  },
  web: {
    bundler: 'metro',
    output: 'static',
    favicon: './assets/images/favicon.png',
  },
  plugins: [
    'expo-router',
    'expo-localization',
    '@sentry/react-native/expo',
    'expo-apple-authentication',
    // Reads the Firebase plist / google-services.json already wired above (adds the reversed-client URL scheme).
    '@react-native-google-signin/google-signin',
    // react-native-maps 1.29 (Expo SDK 58): writes com.google.android.geo.API_KEY
    // when androidGoogleMapsApiKey is non-empty, and omits it when empty.
    // No iosGoogleMapsApiKey — iOS stays on Apple Maps.
    [
      'react-native-maps',
      {
        androidGoogleMapsApiKey,
      },
    ],
    [
      'expo-location',
      {
        locationWhenInUsePermission:
          'WildWindow uses your location only to snap to a coarse area cell on this device. Exact coordinates are never stored or sent.',
        isIosBackgroundLocationEnabled: false,
        isAndroidBackgroundLocationEnabled: false,
      },
    ],
    [
      'expo-image-picker',
      {
        photosPermission:
          'WildWindow reads your wildlife photo so you can log camera settings. GPS is stripped on this device before upload.',
        cameraPermission: false,
        microphonePermission: false,
      },
    ],
    // expo-image-manipulator is a runtime dependency (logbook EXIF strip), not a
    // config plugin — listing it here makes `expo config` / `eas init` fail.
    [
      'expo-splash-screen',
      {
        image: './assets/images/splash-icon.png',
        // Light-forward outdoor splash (matches assets/splash/splash-light.png).
        backgroundColor: '#F4F7F5',
        resizeMode: 'contain',
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
  },
  extra: {
    apiUrl: resolveApiUrl(),
    // Public web origin for `/api/og/...` share cards (T6.11).
    siteUrl: process.env['EXPO_PUBLIC_SITE_URL'] ?? 'https://wildwindow.arsalandev.studio',
    // Public web-app JSON (EXPO_PUBLIC_FIREBASE_CONFIG). Empty when unset.
    firebaseConfig: process.env['EXPO_PUBLIC_FIREBASE_CONFIG'] ?? '',
    // Public Google OAuth *web* client ID (Firebase Console -> Auth -> Google). Required on Android.
    googleWebClientId: process.env['EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID'] ?? '',
    // Optional public observability keys (T9.1 / WPO-129). Empty when unset.
    sentryDsn: process.env['EXPO_PUBLIC_SENTRY_DSN'] ?? '',
    posthogKey: process.env['EXPO_PUBLIC_POSTHOG_KEY'] ?? '',
    posthogHost: process.env['EXPO_PUBLIC_POSTHOG_HOST'] ?? '',
    eas: {
      projectId: EAS_PROJECT_ID,
    },
  },
});
