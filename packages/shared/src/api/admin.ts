import { z } from 'zod';

import {
  RegionIdSchema,
  SensitivityTierSchema,
  TaxonIdSchema,
  TaxonRegionReviewStatusSchema,
} from './common.js';

/** GET /v1/admin/session — confirms database admin or reviewer role (T5.13 / T7.6). */
export const AdminSessionSchema = z.object({
  ok: z.literal(true),
  role: z.enum(['admin', 'reviewer']),
  userId: z.string().uuid(),
  /** Set when `role === 'reviewer'`; null for admins. */
  reviewerRegion: RegionIdSchema.nullable(),
});
export type AdminSession = z.infer<typeof AdminSessionSchema>;

/** GET /v1/admin/species/:taxonId query */
export const AdminSpeciesQuerySchema = z.object({
  region: RegionIdSchema,
});
export type AdminSpeciesQuery = z.infer<typeof AdminSpeciesQuerySchema>;

/** Admin card payload (draft or reviewed; reviewedBy may be null while draft). */
export const AdminSpeciesCardSchema = z.object({
  bodyMd: z.string().min(1),
  settings: z.record(z.unknown()),
  ethicsMd: z.string().nullable(),
  legalMd: z.string().nullable(),
  status: z.enum(['draft', 'reviewed']),
  reviewedBy: z.string().nullable(),
  reviewedAt: z.string().datetime().nullable(),
});
export type AdminSpeciesCard = z.infer<typeof AdminSpeciesCardSchema>;

/** GET / PATCH /v1/admin/species/:taxonId — card body for a region. */
export const AdminSpeciesCardPatchSchema = z.object({
  region: RegionIdSchema,
  bodyMd: z.string().min(1).optional(),
  settings: z.record(z.unknown()).optional(),
  ethicsMd: z.string().nullable().optional(),
  legalMd: z.string().nullable().optional(),
  status: z.enum(['draft', 'reviewed']).optional(),
});
export type AdminSpeciesCardPatch = z.infer<typeof AdminSpeciesCardPatchSchema>;

export const AdminSpeciesResponseSchema = z.object({
  taxonId: TaxonIdSchema,
  regionSlug: RegionIdSchema,
  card: AdminSpeciesCardSchema.nullable(),
  cardStatus: z.enum(['draft', 'reviewed', 'missing']),
});
export type AdminSpeciesResponse = z.infer<typeof AdminSpeciesResponseSchema>;

/** GET / PATCH /v1/admin/taxon-region/:taxonId/:region */
export const AdminTaxonRegionPatchSchema = z.object({
  tier: SensitivityTierSchema.optional(),
  lockoutMonths: z.array(z.number().int().min(1).max(12)).optional(),
  reviewer: z.string().min(1).optional(),
});
export type AdminTaxonRegionPatch = z.infer<typeof AdminTaxonRegionPatchSchema>;

export const AdminTaxonRegionSchema = z.object({
  taxonId: TaxonIdSchema,
  regionSlug: RegionIdSchema,
  scientificName: z.string().min(1).optional(),
  tier: SensitivityTierSchema,
  lockoutMonths: z.array(z.number().int().min(1).max(12)),
  reviewer: z.string().nullable(),
  reviewedAt: z.string().datetime().nullable(),
  reviewStatus: TaxonRegionReviewStatusSchema.nullable(),
  reviewComment: z.string().nullable(),
});
export type AdminTaxonRegion = z.infer<typeof AdminTaxonRegionSchema>;

/** GET /v1/admin/taxon-regions */
export const AdminTaxonRegionsQuerySchema = z.object({
  region: RegionIdSchema,
  reviewStatus: TaxonRegionReviewStatusSchema.optional(),
});
export type AdminTaxonRegionsQuery = z.infer<typeof AdminTaxonRegionsQuerySchema>;

export const AdminTaxonRegionsResponseSchema = z.object({
  rows: z.array(AdminTaxonRegionSchema),
});
export type AdminTaxonRegionsResponse = z.infer<typeof AdminTaxonRegionsResponseSchema>;

/**
 * PATCH /v1/admin/taxon-region/:taxonId/:region/review
 * Reviewers (and admins) approve or flag a sensitivity row; does not change tier/lockouts.
 */
export const AdminTaxonRegionReviewPatchSchema = z
  .object({
    status: TaxonRegionReviewStatusSchema,
    comment: z.string().max(2000).optional(),
  })
  .superRefine((value, ctx) => {
    if (value.status === 'flagged') {
      const comment = value.comment;
      if (comment === undefined || comment.trim().length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'comment is required when status is flagged',
          path: ['comment'],
        });
      }
    }
  });
export type AdminTaxonRegionReviewPatch = z.infer<typeof AdminTaxonRegionReviewPatchSchema>;

export const ChallengeEntryModerationStatusSchema = z.enum(['pending', 'approved', 'rejected']);
export type ChallengeEntryModerationStatus = z.infer<typeof ChallengeEntryModerationStatusSchema>;

/** GET /v1/admin/challenge-entries */
export const AdminChallengeEntriesQuerySchema = z.object({
  status: ChallengeEntryModerationStatusSchema.optional(),
});
export type AdminChallengeEntriesQuery = z.infer<typeof AdminChallengeEntriesQuerySchema>;

export const AdminChallengeEntrySchema = z.object({
  id: z.string().min(1),
  challengeSlug: z.string().min(1),
  userId: z.string().uuid(),
  countryCode: z.string().length(2),
  regionLabel: z.string().min(1),
  photoKey: z.string().min(1),
  status: ChallengeEntryModerationStatusSchema,
  rejectReason: z.string().nullable(),
  publishAfter: z.string().datetime(),
  createdAt: z.string().datetime(),
});
export type AdminChallengeEntry = z.infer<typeof AdminChallengeEntrySchema>;

export const AdminChallengeEntriesResponseSchema = z.object({
  entries: z.array(AdminChallengeEntrySchema),
});
export type AdminChallengeEntriesResponse = z.infer<typeof AdminChallengeEntriesResponseSchema>;

/** PATCH /v1/admin/challenge-entries/:id */
export const AdminChallengeEntryPatchSchema = z
  .object({
    status: ChallengeEntryModerationStatusSchema,
    rejectReason: z.string().max(1000).nullable().optional(),
  })
  .superRefine((value, ctx) => {
    if (value.status === 'rejected') {
      const reason = value.rejectReason;
      if (reason === undefined || reason === null || reason.trim().length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'rejectReason is required when status is rejected',
          path: ['rejectReason'],
        });
      }
    }
  });
export type AdminChallengeEntryPatch = z.infer<typeof AdminChallengeEntryPatchSchema>;

/** Matches `apps/worker` ingest_runs.status values (Phase 3). */
export const IngestRunStatusSchema = z.enum(['requested', 'succeeded', 'failed']);
export type IngestRunStatus = z.infer<typeof IngestRunStatusSchema>;

/** GET /v1/admin/ingest-runs */
export const AdminIngestRunSchema = z.object({
  id: z.string().min(1),
  source: z.string().min(1),
  regionSlug: RegionIdSchema,
  kind: z.string().min(1),
  gbifDownloadKey: z.string().nullable(),
  doi: z.string().nullable(),
  status: IngestRunStatusSchema,
  total: z.number().int().nonnegative().nullable(),
  loaded: z.number().int().nonnegative().nullable(),
  rejectedLicence: z.number().int().nonnegative().nullable(),
  rejectedCoords: z.number().int().nonnegative().nullable(),
  rejectedOther: z.number().int().nonnegative().nullable(),
  startedAt: z.string().datetime().nullable(),
  finishedAt: z.string().datetime().nullable(),
});
export type AdminIngestRun = z.infer<typeof AdminIngestRunSchema>;

export const AdminIngestRunsResponseSchema = z.object({
  runs: z.array(AdminIngestRunSchema),
});
export type AdminIngestRunsResponse = z.infer<typeof AdminIngestRunsResponseSchema>;
