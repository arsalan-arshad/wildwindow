import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sentryInit = vi.fn();

vi.mock('@sentry/nestjs', () => ({
  init: (...args: unknown[]) => {
    sentryInit(...args);
  },
}));

describe('api sentry bootstrap (T9.1 / WPO-129)', () => {
  const originalDsn = process.env['SENTRY_DSN'];

  beforeEach(() => {
    vi.resetModules();
    sentryInit.mockClear();
    delete process.env['SENTRY_DSN'];
  });

  afterEach(() => {
    if (originalDsn === undefined) {
      delete process.env['SENTRY_DSN'];
    } else {
      process.env['SENTRY_DSN'] = originalDsn;
    }
  });

  it('stays disabled when SENTRY_DSN is unset', async () => {
    const { isApiSentryEnabled } = await import('./instrument.js');
    expect(isApiSentryEnabled()).toBe(false);
    expect(sentryInit).not.toHaveBeenCalled();
  });

  it('inits Sentry with beforeSend and beforeSendTransaction scrubbing when SENTRY_DSN is set', async () => {
    process.env['SENTRY_DSN'] = 'https://api@sentry.invalid/3';
    const { isApiSentryEnabled } = await import('./instrument.js');

    expect(isApiSentryEnabled()).toBe(true);
    expect(sentryInit).toHaveBeenCalledTimes(1);

    const options = sentryInit.mock.calls[0]?.[0] as {
      dsn: string;
      beforeSend: (event: Record<string, unknown>) => Record<string, unknown>;
      beforeSendTransaction: (event: Record<string, unknown>) => Record<string, unknown>;
    };
    expect(options.dsn).toBe('https://api@sentry.invalid/3');

    const scrubbed = options.beforeSend({
      extra: { lat: 24.86, region: 'sindh', email: 'user@example.test' },
    });
    expect(scrubbed['extra']).toEqual({ region: 'sindh', email: '[Filtered]' });

    const scrubbedTx = options.beforeSendTransaction({
      request: { url: 'https://api.example/v1/forecast?cell=87194e699ffffff&taxonId=1' },
      extra: { lng: 67.01, tier: 'open' },
    });
    expect(scrubbedTx['request']).toEqual({
      url: 'https://api.example/v1/forecast?cell=%5BFiltered%5D&taxonId=1',
    });
    expect(scrubbedTx['extra']).toEqual({ tier: 'open' });
  });
});
