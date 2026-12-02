/**
 * Sentry for the mobile shell (T9.1).
 * Scrubs PII and location via `@wildwindow/shared/sentry-scrub` before send.
 */
import * as Sentry from '@sentry/react-native';
import { scrubSentryEvent } from '@wildwindow/shared/sentry-scrub';
import Constants from 'expo-constants';

export type SentryLikeError = Error | string | unknown;

let initializedDsn: string | undefined;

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

function readDsn(): string | undefined {
  const fromEnv = process.env['EXPO_PUBLIC_SENTRY_DSN']?.trim();
  if (fromEnv !== undefined && fromEnv.length > 0) {
    return fromEnv;
  }
  return readExtraString('sentryDsn');
}

/**
 * Init when `EXPO_PUBLIC_SENTRY_DSN` is present. Safe and idempotent per DSN
 * so repeated calls do not re-initialize the SDK.
 */
export function initSentry(): void {
  const dsn = readDsn();
  if (dsn === undefined) {
    initializedDsn = undefined;
    return;
  }
  if (initializedDsn === dsn) {
    return;
  }

  Sentry.init({
    dsn,
    environment: process.env['NODE_ENV'] ?? 'development',
    tracesSampleRate: 0.1,
    beforeSend(event) {
      return scrubSentryEvent(
        event as unknown as Record<string, unknown>,
      ) as unknown as typeof event;
    },
    beforeSendTransaction(event) {
      return scrubSentryEvent(
        event as unknown as Record<string, unknown>,
      ) as unknown as typeof event;
    },
  });
  initializedDsn = dsn;
}

export function isSentryEnabled(): boolean {
  return initializedDsn !== undefined;
}

/**
 * Capture an exception. Logs in development when Sentry is not configured.
 */
export function captureException(error: SentryLikeError, context?: Record<string, unknown>): void {
  if (initializedDsn === undefined) {
    initSentry();
  }
  if (initializedDsn !== undefined) {
    Sentry.captureException(error, context !== undefined ? { extra: context } : undefined);
    return;
  }
  if (process.env['NODE_ENV'] !== 'production') {
    const message = error instanceof Error ? error.message : String(error);
    console.warn('[sentry]', message, context ?? {});
  }
}
