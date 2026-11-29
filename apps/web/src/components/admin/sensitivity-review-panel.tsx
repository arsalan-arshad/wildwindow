'use client';

import { useCallback, useEffect, useState } from 'react';

import {
  RegionIdSchema,
  type AdminTaxonRegion,
  type TaxonRegionReviewStatus,
} from '@wildwindow/shared/api';
import type { z } from 'zod';

type RegionId = z.infer<typeof RegionIdSchema>;
import { ApiClientError, type ApiClient } from '@wildwindow/shared/client';

import { useAuth } from '@/lib/auth/auth-context';

const REGIONS: { value: RegionId; label: string }[] = [
  { value: 'scotland', label: 'Scotland' },
  { value: 'sindh', label: 'Sindh' },
];

export type SensitivityReviewPanelProps = {
  readonly apiClient?: ApiClient | null;
  /** When set, region select is locked (reviewer mode). */
  readonly lockedRegion?: RegionId;
  readonly mode: 'admin' | 'reviewer';
};

export function SensitivityReviewPanel({
  apiClient: injected,
  lockedRegion,
  mode,
}: SensitivityReviewPanelProps) {
  const auth = useAuth();
  const apiClient = injected !== undefined ? injected : auth.apiClient;

  const [region, setRegion] = useState<RegionId>(lockedRegion ?? 'scotland');
  const [filter, setFilter] = useState<'all' | TaxonRegionReviewStatus>(
    mode === 'admin' ? 'flagged' : 'all',
  );
  const [rows, setRows] = useState<AdminTaxonRegion[]>([]);
  const [comments, setComments] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (lockedRegion !== undefined) {
      setRegion(lockedRegion);
    }
  }, [lockedRegion]);

  const load = useCallback(async () => {
    if (apiClient === null) {
      setError('API is not configured.');
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const response = await apiClient.admin.taxonRegions.list({
        region,
        ...(filter === 'all' ? {} : { reviewStatus: filter }),
      });
      setRows(response.rows);
      setMessage(`Loaded ${String(response.rows.length)} row(s).`);
    } catch (err: unknown) {
      setRows([]);
      setError(err instanceof ApiClientError ? err.message : 'Failed to load tiers.');
    } finally {
      setBusy(false);
    }
  }, [apiClient, filter, region]);

  useEffect(() => {
    void load();
  }, [load]);

  async function submitReview(row: AdminTaxonRegion, status: TaxonRegionReviewStatus) {
    if (apiClient === null) {
      setError('API is not configured.');
      return;
    }
    const key = row.taxonId;
    const comment = (comments[key] ?? '').trim();
    if (status === 'flagged' && comment.length === 0) {
      setError('Add a comment before flagging.');
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const after = await apiClient.admin.taxonRegion.review(row.taxonId, region, {
        status,
        ...(comment.length > 0 ? { comment } : {}),
      });
      setRows((prev) => prev.map((r) => (r.taxonId === after.taxonId ? after : r)));
      setMessage(
        status === 'approved'
          ? `Approved ${after.scientificName ?? after.taxonId}.`
          : `Flagged ${after.scientificName ?? after.taxonId}.`,
      );
    } catch (err: unknown) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to submit review.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-4" aria-labelledby="sensitivity-review-heading">
      <h2 id="sensitivity-review-heading" className="font-display text-2xl text-ink">
        {mode === 'reviewer' ? 'Tiers and lockouts' : 'Review flags'}
      </h2>
      <p className="text-sm text-ink-muted">
        {mode === 'reviewer'
          ? 'Approve or flag sensitivity tiers for your assigned region. You cannot change tiers or lockouts.'
          : 'Conservation reviewer flags and comments. Change tiers in the editor above when you decide.'}
      </p>

      <div className="flex flex-wrap gap-3">
        {lockedRegion === undefined ? (
          <label className="text-sm">
            <span className="text-ink-muted">Region</span>
            <select
              value={region}
              onChange={(e) => {
                const parsed = RegionIdSchema.safeParse(e.target.value);
                if (parsed.success) {
                  setRegion(parsed.data);
                }
              }}
              className="ml-2 rounded border border-forest-800/20 bg-paper px-2 py-1"
            >
              {REGIONS.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <p className="text-sm text-ink-muted">
            Region: <span className="text-ink">{region}</span>
          </p>
        )}
        <label className="text-sm">
          <span className="text-ink-muted">Filter</span>
          <select
            value={filter}
            onChange={(e) => {
              const value = e.target.value;
              if (value === 'all' || value === 'approved' || value === 'flagged') {
                setFilter(value);
              }
            }}
            className="ml-2 rounded border border-forest-800/20 bg-paper px-2 py-1"
          >
            <option value="all">All</option>
            <option value="approved">Approved</option>
            <option value="flagged">Flagged</option>
          </select>
        </label>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            void load();
          }}
          className="rounded border border-forest-800/30 px-3 py-1 text-sm text-forest-800 disabled:opacity-60"
        >
          Refresh
        </button>
      </div>

      {error !== null ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
      {message !== null ? (
        <p role="status" className="text-sm text-forest-600">
          {message}
        </p>
      ) : null}

      {rows.length === 0 ? (
        <p className="text-sm text-ink-muted">No rows for this filter.</p>
      ) : (
        <ul className="space-y-4">
          {rows.map((row) => (
            <li
              key={row.taxonId}
              className="rounded-lg border border-forest-800/15 bg-mist/30 p-4 text-sm"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-display text-lg text-ink">
                  {row.scientificName ?? `Taxon ${row.taxonId}`}
                </h3>
                <p className="text-ink-muted">
                  tier <span className="text-ink">{row.tier}</span>
                  {row.lockoutMonths.length > 0
                    ? ` · lockout [${row.lockoutMonths.join(', ')}]`
                    : ''}
                </p>
              </div>
              <p className="mt-1 text-ink-muted">
                Status: <span className="text-ink">{row.reviewStatus ?? 'pending'}</span>
                {row.reviewer !== null ? ` · signed by ${row.reviewer}` : ''}
                {row.reviewedAt !== null ? ` · ${row.reviewedAt}` : ''}
              </p>
              {row.reviewComment !== null && row.reviewComment.length > 0 ? (
                <p className="mt-1 text-ink">Comment: {row.reviewComment}</p>
              ) : null}

              {mode === 'reviewer' ? (
                <div className="mt-3 space-y-2">
                  <label className="block text-sm">
                    <span className="text-ink-muted">Comment</span>
                    <textarea
                      value={comments[row.taxonId] ?? ''}
                      onChange={(e) => {
                        const value = e.target.value;
                        setComments((prev) => ({ ...prev, [row.taxonId]: value }));
                      }}
                      rows={2}
                      className="mt-1 w-full rounded border border-forest-800/20 bg-paper px-3 py-2"
                      placeholder="Required when flagging"
                    />
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        void submitReview(row, 'approved');
                      }}
                      className="rounded bg-forest-800 px-3 py-1.5 text-sm font-medium text-mist disabled:opacity-60"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        void submitReview(row, 'flagged');
                      }}
                      className="rounded border border-danger/40 px-3 py-1.5 text-sm text-danger disabled:opacity-60"
                    >
                      Flag
                    </button>
                  </div>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
