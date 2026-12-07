import type { MetadataRoute } from 'next';

import { absoluteSiteUrl, canonicalSiteOrigin } from '@/lib/sitemap';

/**
 * App Router robots.txt — allow public crawlers; point at `/sitemap.xml`.
 * Admin and API routes are disallowed; public marketing/legal stay crawlable.
 */
export default function robots(): MetadataRoute.Robots {
  const origin = canonicalSiteOrigin();
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/admin/', '/api/'],
    },
    sitemap: absoluteSiteUrl(origin, '/sitemap.xml'),
  };
}
