/**
 * Export approved `ref.taxon_region` sign-offs into `data/sensitive-species.yaml`.
 *
 * Usage: `pnpm data:sensitivity-export`
 */
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  applyApprovedSignOffs,
  loadEnv,
  RegionIdSchema,
  SensitiveSpeciesFileSchema,
  serializeSensitiveSpeciesFile,
  validateDataDir,
  type ApprovedSensitivitySignOff,
} from '@wildwindow/shared';
import { and, eq, isNotNull } from 'drizzle-orm';
import { z } from 'zod';

import { createDb } from './client.js';
import { regions, taxa, taxonRegion } from './schema/ref.js';

const exportEnvSchema = z.object({
  DATABASE_URL: z.string().min(1),
});

export type RunSensitivityExportOptions = {
  readonly dataDir: string;
  readonly env?: z.infer<typeof exportEnvSchema>;
  readonly dryRun?: boolean;
};

export type RunSensitivityExportResult = {
  readonly yamlPath: string;
  readonly approvedCount: number;
  readonly updated: number;
  readonly missingInYaml: readonly ApprovedSensitivitySignOff[];
  readonly wrote: boolean;
};

export async function runSensitivityExport(
  options: RunSensitivityExportOptions,
): Promise<RunSensitivityExportResult> {
  const env = options.env ?? loadEnv(exportEnvSchema);
  const yamlPath = path.join(options.dataDir, 'sensitive-species.yaml');

  // Validate current YAML before mutating.
  const { sensitiveSpecies } = validateDataDir(options.dataDir);

  const { db, pool } = createDb({ connectionString: env.DATABASE_URL });
  try {
    const rows = await db
      .select({
        scientificName: taxa.scientificName,
        regionSlug: regions.slug,
        reviewer: taxonRegion.reviewer,
        reviewedAt: taxonRegion.reviewedAt,
        reviewStatus: taxonRegion.reviewStatus,
      })
      .from(taxonRegion)
      .innerJoin(taxa, eq(taxa.id, taxonRegion.taxonId))
      .innerJoin(regions, eq(regions.id, taxonRegion.regionId))
      .where(and(eq(taxonRegion.reviewStatus, 'approved'), isNotNull(taxonRegion.reviewer)));

    const approved: ApprovedSensitivitySignOff[] = [];
    for (const row of rows) {
      if (row.reviewer === null || row.reviewedAt === null) {
        continue;
      }
      const region = RegionIdSchema.parse(row.regionSlug);
      approved.push({
        scientificName: row.scientificName,
        region,
        reviewer: row.reviewer,
        reviewedAt: row.reviewedAt.toISOString(),
      });
    }

    const merged = applyApprovedSignOffs(sensitiveSpecies, approved);
    // Re-validate after merge.
    SensitiveSpeciesFileSchema.parse(merged.file);

    const wrote = !options.dryRun && merged.updated > 0;
    if (wrote) {
      await writeFile(yamlPath, serializeSensitiveSpeciesFile(merged.file), 'utf8');
    }

    return {
      yamlPath,
      approvedCount: approved.length,
      updated: merged.updated,
      missingInYaml: merged.missingInYaml,
      wrote,
    };
  } finally {
    await pool.end();
  }
}

async function main(): Promise<void> {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const repoRoot = path.resolve(here, '../../..');
  const dataDir = process.argv[2] ?? path.join(repoRoot, 'data');
  const dryRun = process.argv.includes('--dry-run');

  const result = await runSensitivityExport({ dataDir, dryRun });
  // eslint-disable-next-line no-console -- CLI progress for pnpm data:sensitivity-export
  console.log(
    JSON.stringify(
      {
        yamlPath: result.yamlPath,
        approvedCount: result.approvedCount,
        updated: result.updated,
        missingInYaml: result.missingInYaml.map((row) => `${row.scientificName}@${row.region}`),
        wrote: result.wrote,
        dryRun,
      },
      null,
      2,
    ),
  );
}

const isMain =
  process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  main().catch((error: unknown) => {
    // eslint-disable-next-line no-console -- CLI error path
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
