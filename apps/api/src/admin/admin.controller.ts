import { Body, Controller, Get, Param, Patch, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AdminChallengeEntriesQuerySchema,
  AdminChallengeEntriesResponseSchema,
  AdminChallengeEntryPatchSchema,
  AdminChallengeEntrySchema,
  AdminIngestRunsResponseSchema,
  AdminSessionSchema,
  AdminSpeciesCardPatchSchema,
  AdminSpeciesQuerySchema,
  AdminSpeciesResponseSchema,
  AdminTaxonRegionPatchSchema,
  AdminTaxonRegionReviewPatchSchema,
  AdminTaxonRegionSchema,
  AdminTaxonRegionsQuerySchema,
  AdminTaxonRegionsResponseSchema,
  RegionIdSchema,
  type AdminChallengeEntriesQuery,
  type AdminChallengeEntriesResponse,
  type AdminChallengeEntry,
  type AdminChallengeEntryPatch,
  type AdminIngestRunsResponse,
  type AdminSession,
  type AdminSpeciesCardPatch,
  type AdminSpeciesResponse,
  type AdminTaxonRegion,
  type AdminTaxonRegionPatch,
  type AdminTaxonRegionReviewPatch,
  type AdminTaxonRegionsQuery,
  type AdminTaxonRegionsResponse,
  type RegionId,
} from '@wildwindow/shared';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { AdminOrReviewerGuard } from '../auth/admin-or-reviewer.guard.js';
import { AdminRoleGuard } from '../auth/admin-role.guard.js';
import { FirebaseAuthGuard } from '../auth/firebase-auth.guard.js';
import { type RequestWithOptionalUser } from '../geoprivacy/owner-location.js';
import { forbiddenError, unauthorizedError, validationError } from '../http/api-error.js';

import { AdminService } from './admin.service.js';

class AdminSessionDto extends createZodDto(AdminSessionSchema) {}
class AdminSpeciesResponseDto extends createZodDto(AdminSpeciesResponseSchema) {}
class AdminTaxonRegionDto extends createZodDto(AdminTaxonRegionSchema) {}
class AdminTaxonRegionsResponseDto extends createZodDto(AdminTaxonRegionsResponseSchema) {}
class AdminChallengeEntriesResponseDto extends createZodDto(AdminChallengeEntriesResponseSchema) {}
class AdminChallengeEntryDto extends createZodDto(AdminChallengeEntrySchema) {}
class AdminIngestRunsResponseDto extends createZodDto(AdminIngestRunsResponseSchema) {}

/**
 * Firebase-admin / reviewer surface (ARCHITECTURE §7 / T5.13).
 * Waitlist CSV export remains on ADMIN_TOKEN (early beta).
 * Admin-only routes keep {@link AdminRoleGuard}; session + sensitivity review
 * allow reviewers via {@link AdminOrReviewerGuard} with region checks in the service.
 */
@ApiTags('admin')
@ApiBearerAuth()
@Controller('v1/admin')
@UseGuards(FirebaseAuthGuard)
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('session')
  @UseGuards(AdminOrReviewerGuard)
  @ApiOperation({ summary: 'Confirm the caller has the database admin or reviewer role' })
  @ApiOkResponse({ type: AdminSessionDto })
  session(@Req() req: RequestWithOptionalUser): AdminSession {
    const user = requireStaffUser(req);
    if (user.role === 'admin') {
      return { ok: true, role: 'admin', userId: user.id, reviewerRegion: null };
    }
    return {
      ok: true,
      role: 'reviewer',
      userId: user.id,
      reviewerRegion: requireReviewerRegion(user),
    };
  }

  @Get('species/:taxonId')
  @UseGuards(AdminRoleGuard)
  @ApiOperation({ summary: 'Get species card for admin edit (any status)' })
  @ApiOkResponse({ type: AdminSpeciesResponseDto })
  async getSpecies(
    @Param('taxonId') taxonId: string,
    @Query() query: unknown,
  ): Promise<AdminSpeciesResponse> {
    const parsed = AdminSpeciesQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw validationError(formatZod(parsed.error));
    }
    return this.admin.getSpecies(taxonId, parsed.data.region);
  }

  @Patch('species/:taxonId')
  @UseGuards(AdminRoleGuard)
  @ApiOperation({ summary: 'Create or update a species card (audit-logged)' })
  @ApiOkResponse({ type: AdminSpeciesResponseDto })
  async patchSpecies(
    @Param('taxonId') taxonId: string,
    @Req() req: RequestWithOptionalUser,
    @Body() body: unknown,
  ): Promise<AdminSpeciesResponse> {
    const parsed = AdminSpeciesCardPatchSchema.safeParse(body);
    if (!parsed.success) {
      throw validationError(formatZod(parsed.error));
    }
    const user = requireUser(req);
    const payload: AdminSpeciesCardPatch = parsed.data;
    return this.admin.patchSpecies(taxonId, user.id, actorLabel(user), payload);
  }

  @Get('taxon-regions')
  @UseGuards(AdminOrReviewerGuard)
  @ApiOperation({ summary: 'List taxon–region tiers and lockouts for a region' })
  @ApiOkResponse({ type: AdminTaxonRegionsResponseDto })
  async listTaxonRegions(
    @Req() req: RequestWithOptionalUser,
    @Query() query: unknown,
  ): Promise<AdminTaxonRegionsResponse> {
    const parsed = AdminTaxonRegionsQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw validationError(formatZod(parsed.error));
    }
    const payload: AdminTaxonRegionsQuery = parsed.data;
    return this.admin.listTaxonRegions(payload, staffAccess(req));
  }

  @Get('taxon-region/:taxonId/:region')
  @UseGuards(AdminOrReviewerGuard)
  @ApiOperation({ summary: 'Get taxon–region tier and lockouts' })
  @ApiOkResponse({ type: AdminTaxonRegionDto })
  async getTaxonRegion(
    @Param('taxonId') taxonId: string,
    @Param('region') region: string,
    @Req() req: RequestWithOptionalUser,
  ): Promise<AdminTaxonRegion> {
    return this.admin.getTaxonRegion(taxonId, region, staffAccess(req));
  }

  @Patch('taxon-region/:taxonId/:region')
  @UseGuards(AdminRoleGuard)
  @ApiOperation({
    summary: 'Update sensitivity tier / lockouts (audit-logged, clears forecast cache)',
  })
  @ApiOkResponse({ type: AdminTaxonRegionDto })
  async patchTaxonRegion(
    @Param('taxonId') taxonId: string,
    @Param('region') region: string,
    @Req() req: RequestWithOptionalUser,
    @Body() body: unknown,
  ): Promise<AdminTaxonRegion> {
    const parsed = AdminTaxonRegionPatchSchema.safeParse(body);
    if (!parsed.success) {
      throw validationError(formatZod(parsed.error));
    }
    const user = requireUser(req);
    const payload: AdminTaxonRegionPatch = parsed.data;
    return this.admin.patchTaxonRegion(taxonId, region, user.id, actorLabel(user), payload);
  }

  @Patch('taxon-region/:taxonId/:region/review')
  @UseGuards(AdminOrReviewerGuard)
  @ApiOperation({
    summary: 'Approve or flag a sensitivity row (audit-logged; does not change tier)',
  })
  @ApiOkResponse({ type: AdminTaxonRegionDto })
  async patchTaxonRegionReview(
    @Param('taxonId') taxonId: string,
    @Param('region') region: string,
    @Req() req: RequestWithOptionalUser,
    @Body() body: unknown,
  ): Promise<AdminTaxonRegion> {
    const parsed = AdminTaxonRegionReviewPatchSchema.safeParse(body);
    if (!parsed.success) {
      throw validationError(formatZod(parsed.error));
    }
    const user = requireStaffUser(req);
    const payload: AdminTaxonRegionReviewPatch = parsed.data;
    return this.admin.patchTaxonRegionReview(
      taxonId,
      region,
      user.id,
      actorLabel(user),
      payload,
      staffAccess(req),
    );
  }

  @Get('challenge-entries')
  @UseGuards(AdminRoleGuard)
  @ApiOperation({ summary: 'List challenge entries for moderation' })
  @ApiOkResponse({ type: AdminChallengeEntriesResponseDto })
  async listChallengeEntries(@Query() query: unknown): Promise<AdminChallengeEntriesResponse> {
    const parsed = AdminChallengeEntriesQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw validationError(formatZod(parsed.error));
    }
    const payload: AdminChallengeEntriesQuery = parsed.data;
    return this.admin.listChallengeEntries(payload);
  }

  @Get('challenge-entries/:id')
  @UseGuards(AdminRoleGuard)
  @ApiOperation({ summary: 'Get one challenge entry for moderation' })
  @ApiOkResponse({ type: AdminChallengeEntryDto })
  async getChallengeEntry(@Param('id') id: string): Promise<AdminChallengeEntry> {
    return this.admin.getChallengeEntry(id);
  }

  @Patch('challenge-entries/:id')
  @UseGuards(AdminRoleGuard)
  @ApiOperation({ summary: 'Approve or reject a challenge entry (audit-logged)' })
  @ApiOkResponse({ type: AdminChallengeEntryDto })
  async patchChallengeEntry(
    @Param('id') id: string,
    @Req() req: RequestWithOptionalUser,
    @Body() body: unknown,
  ): Promise<AdminChallengeEntry> {
    const parsed = AdminChallengeEntryPatchSchema.safeParse(body);
    if (!parsed.success) {
      throw validationError(formatZod(parsed.error));
    }
    const user = requireUser(req);
    const payload: AdminChallengeEntryPatch = parsed.data;
    return this.admin.patchChallengeEntry(id, user.id, payload);
  }

  @Get('ingest-runs')
  @UseGuards(AdminRoleGuard)
  @ApiOperation({ summary: 'List GBIF / data ingestion runs' })
  @ApiOkResponse({ type: AdminIngestRunsResponseDto })
  async listIngestRuns(): Promise<AdminIngestRunsResponse> {
    return this.admin.listIngestRuns();
  }
}

type AdminRequestUser = NonNullable<RequestWithOptionalUser['user']>;

function requireUser(req: RequestWithOptionalUser): AdminRequestUser {
  const user = req.user;
  if (user === undefined) {
    throw unauthorizedError();
  }
  return user;
}

function requireStaffUser(req: RequestWithOptionalUser): AdminRequestUser & {
  readonly role: 'admin' | 'reviewer';
} {
  const user = requireUser(req);
  if (user.role !== 'admin' && user.role !== 'reviewer') {
    throw forbiddenError('Admin or reviewer role required');
  }
  return { ...user, role: user.role };
}

function staffAccess(req: RequestWithOptionalUser): {
  readonly role: 'admin' | 'reviewer';
  readonly reviewerRegion: RegionId | null;
} {
  const user = requireStaffUser(req);
  if (user.role === 'admin') {
    return { role: 'admin', reviewerRegion: null };
  }
  return { role: 'reviewer', reviewerRegion: requireReviewerRegion(user) };
}

function requireReviewerRegion(user: AdminRequestUser): RegionId {
  const parsed = RegionIdSchema.safeParse(user.reviewerRegion);
  if (!parsed.success) {
    throw forbiddenError('Reviewer role requires an assigned region');
  }
  return parsed.data;
}

function actorLabel(user: AdminRequestUser): string {
  if (typeof user.displayName === 'string' && user.displayName.trim().length > 0) {
    return user.displayName.trim();
  }
  if (typeof user.email === 'string' && user.email.trim().length > 0) {
    return user.email.trim();
  }
  return user.id;
}

function formatZod(error: z.ZodError): string {
  const message = error.issues.map((issue) => issue.message).join('; ');
  return message.length > 0 ? message : 'Invalid request';
}
