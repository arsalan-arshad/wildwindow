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
    <section
      className="space-y-4 border-t border-forest-800/10 pt-8"
      aria-labelledby="sensitivity-review-heading"
    >
      <h2 id="sensitivity-review-heading" className="ui-section-title">
        {mode === 'reviewer' ? 'Tiers and lockouts' : 'Review flags'}
      </h2>
      <p className="text-sm text-ink-muted">
        {mode === 'reviewer'
          ? 'Approve or flag sensitivity tiers for your assigned region. You cannot change tiers or lockouts.'
          : 'Conservation reviewer flags and comments. Change tiers in the editor above when you decide.'}
      </p>

      <div className="flex flex-wrap items-end gap-3">
        {lockedRegion === undefined ? (
          <label className="text-sm">
            <span className="font-medium text-ink-muted">Region</span>
            <select
              value={region}
              onChange={(e) => {
                const parsed = RegionIdSchema.safeParse(e.target.value);
                if (parsed.success) {
                  setRegion(parsed.data);
                }
              }}
              className="ui-input ui-input-sm ml-2"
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
            Region: <span className="font-medium text-ink">{region}</span>
          </p>
        )}
        <label className="text-sm">
          <span className="font-medium text-ink-muted">Filter</span>
          <select
            value={filter}
            onChange={(e) => {
              const value = e.target.value;
              if (value === 'all' || value === 'approved' || value === 'flagged') {
                setFilter(value);
              }
            }}
            className="ui-input ui-input-sm ml-2"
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
          className="btn btn-secondary btn-sm"
        >
          {busy ? 'Loading…' : 'Refresh'}
        </button>
      </div>

      {error !== null ? (
        <p role="alert" className="ui-alert ui-alert-error">
          {error}
        </p>
      ) : null}
      {message !== null ? (
        <p role="status" className="ui-alert ui-alert-success">
          {message}
        </p>
      ) : null}

      {rows.length === 0 ? (
        <p className="ui-empty">
          {busy ? (
            <span className="ui-loading">
              <span className="ui-loading-dot" aria-hidden />
              Loading rows…
            </span>
          ) : (
            'No rows for this filter.'
          )}
        </p>
      ) : (
        <ul className="space-y-4">
          {rows.map((row) => (
            <li key={row.taxonId} className="ui-panel text-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-display text-lg text-ink">
                  {row.scientificName ?? `Taxon ${row.taxonId}`}
                </h3>
                <p className="text-ink-muted">
                  tier <span className="font-medium text-ink">{row.tier}</span>
                  {row.lockoutMonths.length > 0
                    ? ` · lockout [${row.lockoutMonths.join(', ')}]`
                    : ''}
                </p>
              </div>
              <p className="mt-2 text-ink-muted">
                Status:{' '}
                <span className="ui-chip align-middle">{row.reviewStatus ?? 'pending'}</span>
                {row.reviewer !== null ? ` · signed by ${row.reviewer}` : ''}
                {row.reviewedAt !== null ? ` · ${row.reviewedAt}` : ''}
              </p>
              {row.reviewComment !== null && row.reviewComment.length > 0 ? (
                <p className="mt-2 rounded-md bg-mist px-3 py-2 text-ink">
                  Comment: {row.reviewComment}
                </p>
              ) : null}

              {mode === 'reviewer' ? (
                <div className="mt-4 space-y-3 border-t border-forest-800/10 pt-4">
                  <label className="block text-sm">
                    <span className="font-medium text-ink-muted">Comment</span>
                    <textarea
                      value={comments[row.taxonId] ?? ''}
                      onChange={(e) => {
                        const value = e.target.value;
                        setComments((prev) => ({ ...prev, [row.taxonId]: value }));
                      }}
                      rows={2}
                      className="ui-textarea mt-1.5"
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
                      className="btn btn-primary btn-sm"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        void submitReview(row, 'flagged');
                      }}
                      className="btn btn-danger btn-sm"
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
