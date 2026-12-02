import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sentryInit = vi.fn();
const sentryCaptureException = vi.fn();
const sentryCaptureRequestError = vi.fn();

vi.mock('@sentry/nextjs', () => ({
  init: (...args: unknown[]) => sentryInit(...args),
  captureException: (...args: unknown[]) => sentryCaptureException(...args),
  captureRequestError: (...args: unknown[]) => sentryCaptureRequestError(...args),
}));

describe('web sentry (T9.1 / WPO-129)', () => {
  const originalPublicDsn = process.env['NEXT_PUBLIC_SENTRY_DSN'];
  const originalServerDsn = process.env['SENTRY_DSN'];

  beforeEach(() => {
    vi.resetModules();
    sentryInit.mockClear();
    sentryCaptureException.mockClear();
    sentryCaptureRequestError.mockClear();
    delete process.env['NEXT_PUBLIC_SENTRY_DSN'];
    delete process.env['SENTRY_DSN'];
  });

  afterEach(() => {
    if (originalPublicDsn === undefined) {
      delete process.env['NEXT_PUBLIC_SENTRY_DSN'];
    } else {
      process.env['NEXT_PUBLIC_SENTRY_DSN'] = originalPublicDsn;
    }
    if (originalServerDsn === undefined) {
      delete process.env['SENTRY_DSN'];
    } else {
      process.env['SENTRY_DSN'] = originalServerDsn;
    }
    vi.unstubAllGlobals();
  });

  it('stays disabled without a DSN and never calls Sentry.init', async () => {
    const { captureException, initSentry, isSentryEnabled } = await import('./sentry');

    initSentry();
    expect(isSentryEnabled()).toBe(false);
    expect(sentryInit).not.toHaveBeenCalled();

    captureException(new Error('no-dsn'));
    expect(sentryCaptureException).not.toHaveBeenCalled();
  });

  it('inits synchronously in the browser with NEXT_PUBLIC_SENTRY_DSN only, idempotently, and scrubs events + transactions', async () => {
    process.env['SENTRY_DSN'] = 'https://server-only@sentry.invalid/99';
    process.env['NEXT_PUBLIC_SENTRY_DSN'] = 'https://browser@sentry.invalid/1';

    const { captureException, initSentry, isSentryEnabled } = await import('./sentry');

    initSentry();
    initSentry();
    expect(isSentryEnabled()).toBe(true);
    expect(sentryInit).toHaveBeenCalledTimes(1);

    const options = sentryInit.mock.calls[0]?.[0] as {
      dsn: string;
      replaysSessionSampleRate: number;
      replaysOnErrorSampleRate: number;
      beforeSend: (event: Record<string, unknown>) => Record<string, unknown>;
      beforeSendTransaction: (event: Record<string, unknown>) => Record<string, unknown>;
    };
    expect(options.dsn).toBe('https://browser@sentry.invalid/1');
    expect(options.replaysSessionSampleRate).toBe(0);
    expect(options.replaysOnErrorSampleRate).toBe(0);

    const scrubbedEvent = options.beforeSend({
      extra: { lat: 55.86, cellR7: '87194e699ffffff', region: 'scotland', email: 'a@b.c' },
    });
    expect(scrubbedEvent['extra']).toEqual({ region: 'scotland', email: '[Filtered]' });

    const scrubbedTx = options.beforeSendTransaction({
      request: {
        url: 'https://wildwindow.example/v1/forecast?cell=87194e699ffffff&region=scotland',
      },
      extra: { lng: -4.25, tier: 'open' },
    });
    expect(scrubbedTx['request']).toEqual({
      url: 'https://wildwindow.example/v1/forecast?cell=%5BFiltered%5D&region=scotland',
    });
    expect(scrubbedTx['extra']).toEqual({ tier: 'open' });

    const err = new Error('boom');
    captureException(err, { digest: 'abc' });
    expect(sentryCaptureException).toHaveBeenCalledWith(err, { extra: { digest: 'abc' } });
  });

  it('ignores server-only SENTRY_DSN in the browser when NEXT_PUBLIC_SENTRY_DSN is unset', async () => {
    process.env['SENTRY_DSN'] = 'https://server-only@sentry.invalid/99';

    const { initSentry, isSentryEnabled } = await import('./sentry');
    initSentry();

    expect(isSentryEnabled()).toBe(false);
    expect(sentryInit).not.toHaveBeenCalled();
  });

  it('prefers SENTRY_DSN over NEXT_PUBLIC_SENTRY_DSN on the server and forwards onRequestError', async () => {
    vi.stubGlobal('window', undefined);
    process.env['SENTRY_DSN'] = 'https://server@sentry.invalid/2';
    process.env['NEXT_PUBLIC_SENTRY_DSN'] = 'https://browser@sentry.invalid/1';

    const { captureRequestError, initSentry, isSentryEnabled } = await import('./sentry');
    initSentry();

    expect(isSentryEnabled()).toBe(true);
    expect(sentryInit).toHaveBeenCalledTimes(1);
    expect((sentryInit.mock.calls[0]?.[0] as { dsn: string }).dsn).toBe(
      'https://server@sentry.invalid/2',
    );

    const err = new Error('ssr-crash');
    const req = { path: '/waitlist', method: 'GET', headers: {} };
    const ctx = {
      routerKind: 'App Router' as const,
      routePath: '/waitlist',
      routeType: 'render' as const,
      revalidateReason: undefined,
    };
    await captureRequestError(err, req, ctx);
    expect(sentryCaptureRequestError).toHaveBeenCalledWith(err, req, ctx);
  });
});
