import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const webSrc = path.join(path.dirname(fileURLToPath(import.meta.url)));

describe('sitemap.xml and robots.txt App Router conventions', () => {
  it('app/sitemap.ts uses MetadataRoute.Sitemap and canonical origin helper', () => {
    const source = readFileSync(path.join(webSrc, 'app/sitemap.ts'), 'utf8');
    expect(source).toMatch(/MetadataRoute\.Sitemap/);
    expect(source).toMatch(/buildPublicSitemapEntries/);
    expect(source).toMatch(/canonicalSiteOrigin/);
    expect(source).not.toMatch(/['"]use client['"]/);
    // Never hardcode a production origin in the route module.
    expect(source).not.toMatch(/https:\/\/wildwindow\.arsalandev\.studio/);
  });

  it('app/robots.ts references sitemap.xml and does not blanket-block public pages', () => {
    const source = readFileSync(path.join(webSrc, 'app/robots.ts'), 'utf8');
    expect(source).toMatch(/MetadataRoute\.Robots/);
    expect(source).toMatch(/\/sitemap\.xml/);
    expect(source).toMatch(/allow:\s*['"]\/['"]/);
    expect(source).toMatch(/disallow:.*\/admin\//);
    expect(source).toMatch(/disallow:.*\/api\//);
    expect(source).not.toMatch(/Disallow:\s*\/$/m);
    expect(source).not.toMatch(/['"]use client['"]/);
  });

  it('sitemap helper lists expected static public paths', () => {
    const source = readFileSync(path.join(webSrc, 'lib/sitemap.ts'), 'utf8');
    for (const pathName of ['/', '/waitlist', '/privacy', '/terms', '/no-pin', '/attributions']) {
      expect(source).toContain(`'${pathName}'`);
    }
    expect(source).toMatch(/isExcludedPublicPath/);
  });
});
