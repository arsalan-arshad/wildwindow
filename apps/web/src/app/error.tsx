'use client';

import { useEffect } from 'react';

import { captureException } from '@/lib/sentry';

type ErrorPageProps = {
  readonly error: Error & { digest?: string };
  readonly reset: () => void;
};

export default function AppError({ error, reset }: ErrorPageProps) {
  useEffect(() => {
    captureException(error, error.digest !== undefined ? { digest: error.digest } : undefined);
  }, [error]);

  return (
    <main className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-start justify-center gap-4 px-6 py-16">
      <h1 className="font-display text-2xl font-semibold text-forest-950">Something went wrong</h1>
      <p className="text-base text-ink-muted">
        We could not load this page right now. Try again in a moment.
      </p>
      <button
        type="button"
        onClick={reset}
        className="rounded-lg bg-forest-800 px-4 py-2 text-sm font-medium text-white hover:bg-forest-600"
      >
        Try again
      </button>
    </main>
  );
}
