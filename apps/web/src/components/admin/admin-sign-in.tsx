'use client';

import { useState, type FormEvent } from 'react';

import { useAuth } from '@/lib/auth/auth-context';
import { AuthClientError } from '@/lib/auth/types';
import { authErrorMessage } from '@/lib/auth/map-firebase-error';

export function AdminSignIn() {
  const { authConfigured, signInWithEmailPassword } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const form = event.currentTarget;
    const data = new FormData(form);
    const email = String(data.get('email') ?? '');
    const password = String(data.get('password') ?? '');

    setBusy(true);
    try {
      await signInWithEmailPassword(email, password);
    } catch (err: unknown) {
      const code = err instanceof AuthClientError ? err.code : 'unknown';
      setError(authErrorMessage(code));
    } finally {
      setBusy(false);
    }
  }

  if (!authConfigured) {
    return (
      <div className="ui-panel border-gold-soft bg-gold-soft/50 text-ink">
        <h2 className="font-display text-xl text-forest-800">Firebase not configured</h2>
        <p className="mt-2 text-ink-muted">
          Set{' '}
          <code className="rounded bg-paper px-1.5 py-0.5 text-sm">
            NEXT_PUBLIC_FIREBASE_CONFIG
          </code>{' '}
          (JSON: apiKey, authDomain, projectId, appId) as a build-time variable on the web service,
          then rebuild. Admin role still comes from the API database (
          <code className="rounded bg-paper px-1.5 py-0.5 text-sm">
            pnpm worker make-admin &lt;email&gt;
          </code>
          ).
        </p>
      </div>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        void onSubmit(e);
      }}
      className="ui-panel mx-auto max-w-md space-y-5"
      noValidate
    >
      <div>
        <p className="text-sm font-semibold uppercase tracking-[0.12em] text-forest-600">
          WildWindow
        </p>
        <h2 className="ui-section-title mt-1">Admin sign-in</h2>
        <p className="mt-2 text-sm text-ink-muted">
          Firebase identity only. The admin or reviewer role is checked through the API.
        </p>
      </div>
      <label className="block text-sm">
        <span className="font-medium text-ink">Email</span>
        <input
          name="email"
          type="email"
          autoComplete="username"
          required
          className="ui-input mt-1.5"
        />
      </label>
      <label className="block text-sm">
        <span className="font-medium text-ink">Password</span>
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className="ui-input mt-1.5"
        />
      </label>
      {error !== null ? (
        <p role="alert" className="ui-alert ui-alert-error">
          {error}
        </p>
      ) : null}
      <button type="submit" disabled={busy} className="btn btn-primary w-full">
        {busy ? 'Signing in…' : 'Sign in'}
      </button>
    </form>
  );
}
