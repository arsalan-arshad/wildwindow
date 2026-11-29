'use client';

import Link from 'next/link';

import { AdminGate } from '@/components/admin/admin-gate';
import { IngestRunsTable } from '@/components/admin/ingest-runs-table';
import { ModerationQueue } from '@/components/admin/moderation-queue';
import { SensitivityReviewPanel } from '@/components/admin/sensitivity-review-panel';
import { SpeciesCardEditor } from '@/components/admin/species-card-editor';
import { TierLockoutEditor } from '@/components/admin/tier-lockout-editor';
import { useAuth } from '@/lib/auth/auth-context';

export type AdminHubProps = {
  readonly forbiddenRedirectTo?: string;
};

function AdminHubBody() {
  const { adminAccess, adminSession } = useAuth();

  if (adminAccess === 'reviewer') {
    const region = adminSession?.reviewerRegion ?? 'scotland';
    return (
      <>
        <nav aria-label="Reviewer sections" className="flex flex-wrap gap-4 text-sm">
          <a
            href="#sensitivity-review-heading"
            className="text-forest-600 underline-offset-2 hover:underline"
          >
            Tiers and lockouts
          </a>
          <Link href="/" className="text-ink-muted underline-offset-2 hover:underline">
            Back to site
          </Link>
        </nav>
        <SensitivityReviewPanel lockedRegion={region} mode="reviewer" />
      </>
    );
  }

  return (
    <>
      <nav aria-label="Admin sections" className="flex flex-wrap gap-4 text-sm">
        <a
          href="#card-editor-heading"
          className="text-forest-600 underline-offset-2 hover:underline"
        >
          Species cards
        </a>
        <a
          href="#tier-editor-heading"
          className="text-forest-600 underline-offset-2 hover:underline"
        >
          Tiers and lockouts
        </a>
        <a
          href="#sensitivity-review-heading"
          className="text-forest-600 underline-offset-2 hover:underline"
        >
          Review flags
        </a>
        <a
          href="#moderation-queue-heading"
          className="text-forest-600 underline-offset-2 hover:underline"
        >
          Moderation
        </a>
        <a
          href="#ingest-runs-heading"
          className="text-forest-600 underline-offset-2 hover:underline"
        >
          Ingestion runs
        </a>
        <Link href="/" className="text-ink-muted underline-offset-2 hover:underline">
          Back to site
        </Link>
      </nav>
      <SpeciesCardEditor />
      <TierLockoutEditor />
      <SensitivityReviewPanel mode="admin" />
      <ModerationQueue />
      <IngestRunsTable />
    </>
  );
}

export function AdminHub({ forbiddenRedirectTo = '/' }: AdminHubProps) {
  return (
    <AdminGate forbiddenRedirectTo={forbiddenRedirectTo}>
      <AdminHubBody />
    </AdminGate>
  );
}
