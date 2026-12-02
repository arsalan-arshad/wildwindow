import * as Sentry from '@sentry/nextjs';
import { scrubSentryEvent } from '@wildwindow/shared/sentry-scrub';
import type { Instrumentation } from 'next';

export type SentryLikeError = Error | string | unknown;

let initializedDsn: string | undefined;

function readDsn(): string | undefined {
  if (typeof window !== 'undefined') {
    const fromPublic = process.env['NEXT_PUBLIC_SENTRY_DSN']?.trim();
    return fromPublic !== undefined && fromPublic.length > 0 ? fromPublic : undefined;
  }

  const fromServer = process.env['SENTRY_DSN']?.trim();
  if (fromServer !== undefined && fromServer.length > 0) {
    return fromServer;
  }
  const fromPublic = process.env['NEXT_PUBLIC_SENTRY_DSN']?.trim();
  return fromPublic !== undefined && fromPublic.length > 0 ? fromPublic : undefined;
}

/**
 * Init Sentry for the Next.js app (T9.1). Safe no-op without a DSN, idempotent
 * per DSN so StrictMode / repeat calls do not double-initialize the SDK.
 * Synchronous so browser init runs before React hydration and first paint.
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
    // ARCHITECTURE §11 — no session replay in the MVP.
    replaysSessionSampleRate: 0,
    replaysOnErrorSampleRate: 0,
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

export function captureException(error: SentryLikeError, context?: Record<string, unknown>): void {
  if (initializedDsn === undefined) {
    initSentry();
  }
  if (initializedDsn === undefined) {
    if (process.env['NODE_ENV'] !== 'production') {
      const message = error instanceof Error ? error.message : String(error);
      console.warn('[sentry]', message, context ?? {});
    }
    return;
  }
  Sentry.captureException(error, context !== undefined ? { extra: context } : undefined);
}

/**
 * Forward Next.js `onRequestError` server/route errors to Sentry when enabled.
 */
export const captureRequestError: Instrumentation.onRequestError = (
  error,
  request,
  errorContext,
) => {
  if (initializedDsn === undefined) {
    initSentry();
  }
  if (initializedDsn === undefined) {
    return;
  }
  Sentry.captureRequestError(error, request, errorContext);
};
