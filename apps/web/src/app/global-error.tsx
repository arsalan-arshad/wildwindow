'use client';

import { useEffect } from 'react';

import { captureException } from '@/lib/sentry';

type GlobalErrorProps = {
  readonly error: Error & { digest?: string };
  readonly reset: () => void;
};

export default function GlobalError({ error, reset }: GlobalErrorProps) {
  useEffect(() => {
    captureException(error, error.digest !== undefined ? { digest: error.digest } : undefined);
  }, [error]);

  return (
    <html lang="en">
      <body className="bg-paper text-ink antialiased">
        <main className="mx-auto flex min-h-screen max-w-xl flex-col items-start justify-center gap-4 px-6 py-16">
          <h1 className="text-2xl font-semibold">Something went wrong</h1>
          <p className="text-base opacity-80">
            WildWindow hit an unexpected error. Try reloading the page.
          </p>
          <button
            type="button"
            onClick={reset}
            className="rounded-lg bg-forest-800 px-4 py-2 text-sm font-medium text-white"
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
