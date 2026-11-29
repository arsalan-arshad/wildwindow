/**
 * Merge approved conservation sign-offs into `data/sensitive-species.yaml`.
 * Pure helper — DB I/O lives in packages/db / the CLI script.
 */
import { stringify as stringifyYaml } from 'yaml';

import type { RegionId, SensitiveSpeciesFile } from './data-schemas.js';
export type ApprovedSensitivitySignOff = {
  readonly scientificName: string;
  readonly region: RegionId;
  readonly reviewer: string;
  readonly reviewedAt: string;
};

export type SensitivityExportResult = {
  readonly file: SensitiveSpeciesFile;
  readonly updated: number;
  readonly missingInYaml: readonly ApprovedSensitivitySignOff[];
};

/**
 * Apply approved DB sign-offs onto a parsed sensitive-species file.
 * Only updates `reviewer` / `reviewedAt` on matching (scientificName, region) rows.
 * Does not change tiers or lockouts.
 */
export function applyApprovedSignOffs(
  file: SensitiveSpeciesFile,
  approved: readonly ApprovedSensitivitySignOff[],
): SensitivityExportResult {
  const byKey = new Map<string, ApprovedSensitivitySignOff>();
  for (const row of approved) {
    byKey.set(`${row.scientificName.toLowerCase()}::${row.region}`, row);
  }

  let updated = 0;
  const missingInYaml: ApprovedSensitivitySignOff[] = [];
  const matched = new Set<string>();

  const species = file.species.map((entry) => {
    const key = `${entry.scientificName.toLowerCase()}::${entry.region}`;
    const hit = byKey.get(key);
    if (hit === undefined) {
      return entry;
    }
    matched.add(key);
    updated += 1;
    return {
      ...entry,
      reviewer: hit.reviewer,
      reviewedAt: hit.reviewedAt,
    };
  });

  for (const [key, row] of byKey) {
    if (!matched.has(key)) {
      missingInYaml.push(row);
    }
  }

  return {
    file: { version: 1, species },
    updated,
    missingInYaml,
  };
}

/** Serialize sensitive-species for disk (matches resolve-taxa line width). */
export function serializeSensitiveSpeciesFile(file: SensitiveSpeciesFile): string {
  return stringifyYaml(file, { lineWidth: 100 });
}
