import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

/** Optional override for GBIF zip downloads (Railway volume or `/tmp/...`). */
export const WW_DOWNLOAD_DIR_ENV = 'WW_DOWNLOAD_DIR';

/** Repo root (apps/worker/src → ../../..). */
export function repoRoot(): string {
  return resolve(here, '..', '..', '..');
}

export function defaultBetaSpeciesPath(): string {
  return resolve(repoRoot(), 'data', 'beta-species.yaml');
}

/**
 * Directory for GBIF download zips (`gbif:fetch` / `ingest:pipeline`).
 * Prefers `WW_DOWNLOAD_DIR` when set (non-empty); otherwise `<repo>/data/downloads`.
 * In the Railway worker image that default is `/app/data/downloads` (pre-created, owned by `ww`).
 */
export function defaultDownloadDir(env: NodeJS.ProcessEnv = process.env): string {
  const override = env[WW_DOWNLOAD_DIR_ENV]?.trim();
  if (override !== undefined && override.length > 0) {
    return resolve(override);
  }
  return resolve(repoRoot(), 'data', 'downloads');
}

/** Generated worker reports (backtest, ingest summaries). */
export function defaultReportsDir(): string {
  return resolve(repoRoot(), 'reports');
}
