import { afterEach, describe, expect, it } from 'vitest';

import {
  STATIC_PUBLIC_PATHS,
  absoluteSiteUrl,
  buildPublicSitemapEntries,
  canonicalSiteOrigin,
  isExcludedPublicPath,
} from './sitemap';

describe('sitemap helpers', () => {
  const originalSiteUrl = process.env['NEXT_PUBLIC_SITE_URL'];

  afterEach(() => {
    if (originalSiteUrl === undefined) {
      Reflect.deleteProperty(process.env, 'NEXT_PUBLIC_SITE_URL');
    } else {
      process.env['NEXT_PUBLIC_SITE_URL'] = originalSiteUrl;
    }
  });

  it('reads canonical origin from NEXT_PUBLIC_SITE_URL without trailing slash', () => {
    process.env['NEXT_PUBLIC_SITE_URL'] = 'https://example.test/';
    expect(canonicalSiteOrigin()).toBe('https://example.test');
    expect(absoluteSiteUrl(canonicalSiteOrigin(), '/')).toBe('https://example.test/');
    expect(absoluteSiteUrl(canonicalSiteOrigin(), '/privacy')).toBe('https://example.test/privacy');
  });

  it('falls back when NEXT_PUBLIC_SITE_URL is unset', () => {
    Reflect.deleteProperty(process.env, 'NEXT_PUBLIC_SITE_URL');
    expect(canonicalSiteOrigin()).toBe('https://wildwindow.arsalandev.studio');
  });

  it('includes only static public paths by default', () => {
    const now = new Date('2026-12-07T12:00:00.000Z');
    const entries = buildPublicSitemapEntries('https://example.test', [], now);
    const urls = entries.map((entry) => entry.url);

    expect(urls).toEqual([
      'https://example.test/',
      'https://example.test/waitlist',
      'https://example.test/privacy',
      'https://example.test/terms',
      'https://example.test/no-pin',
      'https://example.test/attributions',
    ]);
    expect(STATIC_PUBLIC_PATHS).toHaveLength(urls.length);
    expect(entries[0]?.priority).toBe(1);
  });

  it('appends public challenge and species paths and skips excluded ones', () => {
    const now = new Date('2026-12-07T12:00:00.000Z');
    const entries = buildPublicSitemapEntries(
      'https://example.test',
      [
        { path: '/challenges/same-species-2026', priority: 0.8 },
        { path: '/scotland/red-deer', priority: 0.6 },
        { path: '/admin' },
        { path: '/admin/tiers' },
        { path: '/api/og/forecast' },
        { path: '/landing-page' },
      ],
      now,
    );
    const urls = entries.map((entry) => entry.url);

    expect(urls).toContain('https://example.test/challenges/same-species-2026');
    expect(urls).toContain('https://example.test/scotland/red-deer');
    expect(urls).not.toContain('https://example.test/admin');
    expect(urls).not.toContain('https://example.test/admin/tiers');
    expect(urls).not.toContain('https://example.test/api/og/forecast');
    expect(urls).not.toContain('https://example.test/landing-page');
  });

  it('flags admin, api, and landing-page aliases as excluded', () => {
    expect(isExcludedPublicPath('/admin')).toBe(true);
    expect(isExcludedPublicPath('admin/queue')).toBe(true);
    expect(isExcludedPublicPath('/api/og/challenge/x')).toBe(true);
    expect(isExcludedPublicPath('/landing-page')).toBe(true);
    expect(isExcludedPublicPath('/privacy')).toBe(false);
    expect(isExcludedPublicPath('/challenges/foo')).toBe(false);
  });
});
