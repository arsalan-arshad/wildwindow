import { describe, expect, it } from 'vitest';

import { loadApiEnv } from './api-env.js';

describe('ApiEnv TIDE_PROVIDER (T4.8)', () => {
  it('defaults unset / empty to none', () => {
    expect(loadApiEnv({}).TIDE_PROVIDER).toBe('none');
    expect(loadApiEnv({ TIDE_PROVIDER: '' }).TIDE_PROVIDER).toBe('none');
    expect(loadApiEnv({ TIDE_PROVIDER: '  none  ' }).TIDE_PROVIDER).toBe('none');
  });

  it('rejects unknown providers', () => {
    expect(() => loadApiEnv({ TIDE_PROVIDER: 'worldtides' })).toThrow();
  });
});

describe('ApiEnv Firebase (T5.8)', () => {
  it('allows missing Firebase keys (public routes boot without auth)', () => {
    const env = loadApiEnv({});
    expect(env.FIREBASE_PROJECT_ID).toBeUndefined();
    expect(env.FIREBASE_SERVICE_ACCOUNT_JSON).toBeUndefined();
  });

  it('passes through Firebase keys when set', () => {
    const env = loadApiEnv({
      FIREBASE_PROJECT_ID: 'ww-dev',
      FIREBASE_SERVICE_ACCOUNT_JSON: '{"type":"service_account"}',
    });
    expect(env.FIREBASE_PROJECT_ID).toBe('ww-dev');
    expect(env.FIREBASE_SERVICE_ACCOUNT_JSON).toBe('{"type":"service_account"}');
  });
});

describe('ApiEnv WATCHLIST_LIMIT_FREE (T5.9)', () => {
  it('defaults to 3 when unset', () => {
    expect(loadApiEnv({}).WATCHLIST_LIMIT_FREE).toBe(3);
  });

  it('parses a positive integer', () => {
    expect(loadApiEnv({ WATCHLIST_LIMIT_FREE: '5' }).WATCHLIST_LIMIT_FREE).toBe(5);
  });

  it('rejects non-positive values', () => {
    expect(() => loadApiEnv({ WATCHLIST_LIMIT_FREE: '0' })).toThrow();
  });
});

describe('ApiEnv storage (T5.10)', () => {
  it('allows missing storage keys (resolved at driver factory)', () => {
    const env = loadApiEnv({});
    expect(env.STORAGE_DRIVER).toBeUndefined();
    expect(env.S3_BUCKET).toBeUndefined();
    expect(env.LOCAL_STORAGE_DIR).toBeUndefined();
  });

  it('passes through storage keys when set', () => {
    const env = loadApiEnv({
      STORAGE_DRIVER: 'local',
      S3_BUCKET: 'ww-photos',
      S3_REGION: 'eu-west-2',
      LOCAL_STORAGE_DIR: '/tmp/ww',
      STORAGE_SIGNING_SECRET: 'test-secret',
    });
    expect(env.STORAGE_DRIVER).toBe('local');
    expect(env.S3_BUCKET).toBe('ww-photos');
    expect(env.S3_REGION).toBe('eu-west-2');
    expect(env.LOCAL_STORAGE_DIR).toBe('/tmp/ww');
    expect(env.STORAGE_SIGNING_SECRET).toBe('test-secret');
  });

  it('passes through R2 storage keys when set', () => {
    const env = loadApiEnv({
      STORAGE_DRIVER: 'r2',
      R2_BUCKET: 'ww-r2',
      R2_ENDPOINT: 'https://acct.r2.cloudflarestorage.com',
      R2_ACCOUNT_ID: 'acct',
      R2_ACCESS_KEY_ID: 'key',
      R2_SECRET_ACCESS_KEY: 'secret',
      R2_PUBLIC_URL: 'https://media.example.test',
    });
    expect(env.STORAGE_DRIVER).toBe('r2');
    expect(env.R2_BUCKET).toBe('ww-r2');
    expect(env.R2_ENDPOINT).toBe('https://acct.r2.cloudflarestorage.com');
    expect(env.R2_ACCOUNT_ID).toBe('acct');
    expect(env.R2_ACCESS_KEY_ID).toBe('key');
    expect(env.R2_SECRET_ACCESS_KEY).toBe('secret');
    expect(env.R2_PUBLIC_URL).toBe('https://media.example.test');
  });
});

describe('ApiEnv LOGBOOK_ENC_KEY (T5.11)', () => {
  it('allows missing key (resolved in LogbookService)', () => {
    expect(loadApiEnv({}).LOGBOOK_ENC_KEY).toBeUndefined();
  });

  it('passes through when set', () => {
    const key = Buffer.alloc(32, 3).toString('base64');
    expect(loadApiEnv({ LOGBOOK_ENC_KEY: key }).LOGBOOK_ENC_KEY).toBe(key);
  });
});

describe('ApiEnv observability (T9.1)', () => {
  it('allows missing Sentry / PostHog keys', () => {
    const env = loadApiEnv({});
    expect(env.SENTRY_DSN).toBeUndefined();
    expect(env.POSTHOG_KEY).toBeUndefined();
    expect(env.POSTHOG_HOST).toBeUndefined();
  });

  it('passes through observability keys when set', () => {
    const env = loadApiEnv({
      SENTRY_DSN: 'https://example@sentry.invalid/1',
      POSTHOG_KEY: 'phc_test',
      POSTHOG_HOST: 'https://eu.i.posthog.com',
    });
    expect(env.SENTRY_DSN).toBe('https://example@sentry.invalid/1');
    expect(env.POSTHOG_KEY).toBe('phc_test');
    expect(env.POSTHOG_HOST).toBe('https://eu.i.posthog.com');
  });
});

describe('ApiEnv GITHUB_BUG_REPORT_TOKEN (T9.11)', () => {
  it('allows missing token (fallback URL path)', () => {
    expect(loadApiEnv({}).GITHUB_BUG_REPORT_TOKEN).toBeUndefined();
  });

  it('passes through when set', () => {
    expect(loadApiEnv({ GITHUB_BUG_REPORT_TOKEN: 'ghp_test_token' }).GITHUB_BUG_REPORT_TOKEN).toBe(
      'ghp_test_token',
    );
  });
});

describe('ApiEnv Apple revoke (WPO-125)', () => {
  it('leaves Apple keys unset by default', () => {
    const env = loadApiEnv({});
    expect(env.APPLE_TEAM_ID).toBeUndefined();
    expect(env.APPLE_KEY_ID).toBeUndefined();
    expect(env.APPLE_PRIVATE_KEY).toBeUndefined();
    expect(env.APPLE_CLIENT_ID).toBeUndefined();
  });

  it('passes through Apple keys when set', () => {
    const env = loadApiEnv({
      APPLE_TEAM_ID: 'TEAM123456',
      APPLE_KEY_ID: 'KEY1234567',
      APPLE_PRIVATE_KEY: '-----BEGIN PRIVATE KEY-----',
      APPLE_CLIENT_ID: 'studio.arsalandev.wildwindow',
    });
    expect(env.APPLE_CLIENT_ID).toBe('studio.arsalandev.wildwindow');
  });
});
