/**
 * PostHog EU product analytics for mobile (T9.1).
 * Every event goes through the shared allowlist + geoprivacy key scrubber.
 */
import {
  createAnalytics,
  POSTHOG_EU_HOST,
  type AnalyticsEventName,
  type AnalyticsProperties,
  type SanitizedAnalyticsEvent,
} from '@wildwindow/shared/analytics';
import Constants from 'expo-constants';
import { PostHog } from 'posthog-react-native';

let client: PostHog | null = null;
let initializedConfig: string | undefined;
let analytics = createAnalytics(null);

function readExtraString(key: string): string | undefined {
  const extra = Constants.expoConfig?.extra;
  if (extra !== undefined && typeof extra === 'object' && extra !== null && key in extra) {
    const value = (extra as Record<string, unknown>)[key];
    if (typeof value === 'string' && value.trim().length > 0) {
      return value.trim();
    }
  }
  return undefined;
}

function readKey(): string | undefined {
  const fromEnv = process.env['EXPO_PUBLIC_POSTHOG_KEY']?.trim();
  if (fromEnv !== undefined && fromEnv.length > 0) {
    return fromEnv;
  }
  return readExtraString('posthogKey');
}

function readHost(): string {
  const fromEnv = process.env['EXPO_PUBLIC_POSTHOG_HOST']?.trim();
  if (fromEnv !== undefined && fromEnv.length > 0) {
    return fromEnv;
  }
  return readExtraString('posthogHost') ?? POSTHOG_EU_HOST;
}

/**
 * Init PostHog when `EXPO_PUBLIC_POSTHOG_KEY` is set. Safe no-op otherwise,
 * and idempotent per key + host so repeated calls do not leak clients.
 */
export function initAnalytics(): void {
  const key = readKey();
  if (key === undefined) {
    client = null;
    initializedConfig = undefined;
    analytics = createAnalytics(null);
    return;
  }

  const host = readHost();
  const configSignature = `${key}@${host}`;
  if (initializedConfig !== configSignature) {
    client = new PostHog(key, { host });
    initializedConfig = configSignature;
  }

  analytics = createAnalytics({
    capture(name: AnalyticsEventName, properties) {
      client?.capture(name, properties);
    },
  });
}

export function trackEvent(
  name: string,
  properties?: AnalyticsProperties,
): SanitizedAnalyticsEvent | null {
  if (initializedConfig === undefined) {
    initAnalytics();
  }
  return analytics.track(name, properties);
}

export function isAnalyticsEnabled(): boolean {
  return analytics.isEnabled();
}
