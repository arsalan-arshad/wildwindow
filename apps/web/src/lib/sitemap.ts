import type { MetadataRoute } from 'next';

/** Matches `getSiteUrl()` in `lib/api.ts` when `NEXT_PUBLIC_SITE_URL` is unset. */
const DEFAULT_SITE_URL = 'https://wildwindow.arsalandev.studio';

/** Stable public marketing / legal paths (no auth, admin, or user/location payloads). */
export const STATIC_PUBLIC_PATHS = [
  '/',
  '/waitlist',
  '/privacy',
  '/terms',
  '/no-pin',
  '/attributions',
] as const;

export type PublicSitemapPath = (typeof STATIC_PUBLIC_PATHS)[number] | `/${string}`;

/** Canonical origin from `NEXT_PUBLIC_SITE_URL` (trailing slashes stripped). */
export function canonicalSiteOrigin(siteUrl?: string): string {
  const fromArg = siteUrl?.trim();
  if (fromArg !== undefined && fromArg.length > 0) {
    return fromArg.replace(/\/+$/, '');
  }
  const fromEnv = process.env['NEXT_PUBLIC_SITE_URL']?.trim();
  if (fromEnv !== undefined && fromEnv.length > 0) {
    return fromEnv.replace(/\/+$/, '');
  }
  return DEFAULT_SITE_URL;
}

/** Join origin + path into an absolute URL without double slashes. */
export function absoluteSiteUrl(origin: string, path: string): string {
  const base = canonicalSiteOrigin(origin);
  if (path === '/' || path.length === 0) {
    return `${base}/`;
  }
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${base}${normalized}`;
}

export type SitemapEntryInput = {
  readonly path: string;
  readonly lastModified?: Date;
  readonly changeFrequency?: MetadataRoute.Sitemap[number]['changeFrequency'];
  readonly priority?: number;
};

/**
 * Build sitemap entries for public indexable pages only.
 * Callers supply dynamic paths (species SEO, challenge galleries) after filtering.
 */
export function buildPublicSitemapEntries(
  origin: string,
  dynamicPaths: readonly SitemapEntryInput[] = [],
  now: Date = new Date(),
): MetadataRoute.Sitemap {
  const seen = new Set<string>();
  const entries: MetadataRoute.Sitemap = [];

  for (const path of STATIC_PUBLIC_PATHS) {
    const url = absoluteSiteUrl(origin, path);
    if (seen.has(url)) {
      continue;
    }
    seen.add(url);
    entries.push({
      url,
      lastModified: now,
      changeFrequency: path === '/' ? 'weekly' : 'monthly',
      priority: path === '/' ? 1 : 0.7,
    });
  }

  for (const item of dynamicPaths) {
    // Skip anything that looks like admin, API, or auth-only surfaces.
    if (isExcludedPublicPath(item.path)) {
      continue;
    }
    const url = absoluteSiteUrl(origin, item.path);
    if (seen.has(url)) {
      continue;
    }
    seen.add(url);
    const entry: MetadataRoute.Sitemap[number] = {
      url,
      lastModified: item.lastModified ?? now,
      changeFrequency: item.changeFrequency ?? 'weekly',
      priority: item.priority ?? 0.6,
    };
    entries.push(entry);
  }

  return entries;
}

/** Paths that must never appear in the public sitemap. */
export function isExcludedPublicPath(path: string): boolean {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  if (normalized === '/admin' || normalized.startsWith('/admin/')) {
    return true;
  }
  if (normalized === '/api' || normalized.startsWith('/api/')) {
    return true;
  }
  // Duplicate marketing alias of `/` — keep a single canonical home URL.
  if (normalized === '/landing-page' || normalized.startsWith('/landing-page/')) {
    return true;
  }
  return false;
}
