import {
  addAuthFailureBreadcrumb,
  captureException,
  initSentry,
  isSentryEnabled,
} from '@/lib/sentry';
import * as Sentry from '@sentry/react-native';
import Constants from 'expo-constants';

describe('mobile sentry (T9.1 / WPO-129)', () => {
  const originalDsn = process.env['EXPO_PUBLIC_SENTRY_DSN'];
  const originalExtra = Constants.expoConfig?.extra;

  afterEach(() => {
    if (originalDsn === undefined) {
      delete process.env['EXPO_PUBLIC_SENTRY_DSN'];
    } else {
      process.env['EXPO_PUBLIC_SENTRY_DSN'] = originalDsn;
    }
    if (Constants.expoConfig) {
      Constants.expoConfig.extra = originalExtra;
    }
    jest.mocked(Sentry.init).mockClear();
    jest.mocked(Sentry.captureException).mockClear();
    jest.mocked(Sentry.addBreadcrumb).mockClear();
    initSentry();
  });

  it('stays disabled without a DSN', () => {
    delete process.env['EXPO_PUBLIC_SENTRY_DSN'];
    if (Constants.expoConfig) {
      Constants.expoConfig.extra = {};
    }
    initSentry();
    expect(isSentryEnabled()).toBe(false);
    expect(() => captureException(new Error('shell'))).not.toThrow();
    expect(Sentry.init).not.toHaveBeenCalled();
  });

  it('inits once per DSN with beforeSend and beforeSendTransaction scrubbing', () => {
    process.env['EXPO_PUBLIC_SENTRY_DSN'] = 'https://example@sentry.invalid/1';
    initSentry();
    initSentry();
    expect(isSentryEnabled()).toBe(true);
    expect(Sentry.init).toHaveBeenCalledTimes(1);
    const options = jest.mocked(Sentry.init).mock.calls[0]?.[0] as unknown as {
      dsn: string;
      beforeSend: (event: Record<string, unknown>) => Record<string, unknown>;
      beforeSendTransaction: (event: Record<string, unknown>) => Record<string, unknown>;
    };
    expect(options.dsn).toBe('https://example@sentry.invalid/1');

    const scrubbed = options.beforeSend({
      extra: { lat: 1, region: 'scotland', email: 'a@b.c' },
    });
    expect(scrubbed['extra']).toEqual({ region: 'scotland', email: '[Filtered]' });

    const scrubbedTx = options.beforeSendTransaction({
      request: { url: 'https://api.example/v1/forecast?cell=87194e699ffffff&region=sindh' },
      extra: { lng: 67.0, tier: 'open' },
    });
    expect(scrubbedTx['request']).toEqual({
      url: 'https://api.example/v1/forecast?cell=%5BFiltered%5D&region=sindh',
    });
    expect(scrubbedTx['extra']).toEqual({ tier: 'open' });
  });

  it('falls back to Constants.expoConfig.extra.sentryDsn when env is unset', () => {
    delete process.env['EXPO_PUBLIC_SENTRY_DSN'];
    if (Constants.expoConfig) {
      Constants.expoConfig.extra = { sentryDsn: 'https://extra@sentry.invalid/2' };
    }
    initSentry();
    expect(isSentryEnabled()).toBe(true);
    expect(Sentry.init).toHaveBeenCalledTimes(1);
    const options = jest.mocked(Sentry.init).mock.calls[0]?.[0] as unknown as { dsn: string };
    expect(options.dsn).toBe('https://extra@sentry.invalid/2');
  });

  it('records auth failure breadcrumbs with code + detailCode only (WPO-136)', () => {
    process.env['EXPO_PUBLIC_SENTRY_DSN'] = 'https://example@sentry.invalid/1';
    initSentry();
    addAuthFailureBreadcrumb({ code: 'provider_not_configured', detailCode: 'google:10' });
    expect(Sentry.addBreadcrumb).toHaveBeenCalledWith({
      category: 'auth',
      level: 'error',
      message: 'sign_in_failed',
      data: { code: 'provider_not_configured', detailCode: 'google:10' },
    });
  });
});
