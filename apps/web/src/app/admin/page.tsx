import { AdminHub } from '@/components/admin/admin-hub';

export default function AdminPage() {
  return (
    <div className="space-y-8">
      <header>
        <p className="text-sm font-semibold uppercase tracking-[0.12em] text-forest-600">
          WildWindow · W-07
        </p>
        <h1 className="mt-2 font-display text-3xl text-forest-800 sm:text-4xl">Admin</h1>
        <p className="mt-2 max-w-prose text-ink-muted">
          Curate species cards and sensitivity tiers, moderate challenge entries, and check
          ingestion runs. Conservation reviewers only see tiers for their assigned region. Sign-in
          is Firebase; roles are checked through the API.
        </p>
      </header>
      <AdminHub />
    </div>
  );
}
