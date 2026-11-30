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

const navLinkClass =
  'rounded-md px-2.5 py-1.5 text-forest-600 transition-colors hover:bg-mist hover:text-forest-800';

function AdminHubBody() {
  const { adminAccess, adminSession } = useAuth();

  if (adminAccess === 'reviewer') {
    const region = adminSession?.reviewerRegion ?? 'scotland';
    return (
      <>
        <nav aria-label="Reviewer sections" className="flex flex-wrap gap-1 text-sm">
          <a href="#sensitivity-review-heading" className={navLinkClass}>
            Tiers and lockouts
          </a>
          <Link href="/" className={`${navLinkClass} text-ink-muted`}>
            Back to site
          </Link>
        </nav>
        <SensitivityReviewPanel lockedRegion={region} mode="reviewer" />
      </>
    );
  }

  return (
    <>
      <nav aria-label="Admin sections" className="flex flex-wrap gap-1 text-sm">
        <a href="#card-editor-heading" className={navLinkClass}>
          Species cards
        </a>
        <a href="#tier-editor-heading" className={navLinkClass}>
          Tiers and lockouts
        </a>
        <a href="#sensitivity-review-heading" className={navLinkClass}>
          Review flags
        </a>
        <a href="#moderation-queue-heading" className={navLinkClass}>
          Moderation
        </a>
        <a href="#ingest-runs-heading" className={navLinkClass}>
          Ingestion runs
        </a>
        <Link href="/" className={`${navLinkClass} text-ink-muted`}>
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
