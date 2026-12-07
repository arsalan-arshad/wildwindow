import type { MetadataRoute } from 'next';

import { tryGetServerApiClient } from '@/lib/api';
import {
  buildPublicSitemapEntries,
  canonicalSiteOrigin,
  type SitemapEntryInput,
} from '@/lib/sitemap';
import { fetchReviewedSpeciesParams } from '@/lib/species-catalog';

/**
 * App Router sitemap — served at `/sitemap.xml`.
 * Public indexable pages only (no admin, auth-only, or API surfaces).
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = canonicalSiteOrigin();
  const dynamicPaths = await collectDynamicPublicPaths();
  return buildPublicSitemapEntries(origin, dynamicPaths);
}

async function collectDynamicPublicPaths(): Promise<SitemapEntryInput[]> {
  const client = tryGetServerApiClient();
  if (client === null) {
    return [];
  }

  const paths: SitemapEntryInput[] = [];

  try {
    const challenge = await client.challenges.current();
    // Draft challenges are not public/stable index targets.
    if (challenge.status === 'active' || challenge.status === 'closed') {
      paths.push({
        path: `/challenges/${challenge.slug}`,
        changeFrequency: 'daily',
        priority: 0.8,
      });
    }
  } catch {
    // No live challenge (or API down) — static marketing/legal still ship.
  }

  try {
    const speciesParams = await fetchReviewedSpeciesParams(client);
    for (const param of speciesParams) {
      // Reviewed species SEO pages (W-03): region + species only; never exact coords.
      paths.push({
        path: `/${param.region}/${param.species}`,
        changeFrequency: 'weekly',
        priority: 0.6,
      });
    }
  } catch {
    // API down at request time — omit dynamic species URLs.
  }

  return paths;
}
