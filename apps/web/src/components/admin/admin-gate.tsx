'use client';

import { useEffect, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';

import { AdminSignIn } from '@/components/admin/admin-sign-in';
import { useAuth } from '@/lib/auth/auth-context';

export type AdminGateProps = {
  readonly children: ReactNode;
  /** Where to send signed-in non-staff (acceptance: redirected). */
  readonly forbiddenRedirectTo?: string;
};

/**
 * Requires Firebase sign-in + API admin or reviewer role.
 * Non-staff are redirected away from admin tools.
 */
export function AdminGate({ children, forbiddenRedirectTo = '/' }: AdminGateProps) {
  const { adminAccess, adminSession, signOut, user } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (adminAccess === 'forbidden') {
      router.replace(forbiddenRedirectTo);
    }
  }, [adminAccess, forbiddenRedirectTo, router]);

  if (adminAccess === 'loading') {
    return (
      <p className="ui-loading" role="status">
        <span className="ui-loading-dot" aria-hidden />
        Checking admin access…
      </p>
    );
  }

  if (adminAccess === 'unavailable') {
    return <AdminSignIn />;
  }

  if (adminAccess === 'signed_out') {
    return <AdminSignIn />;
  }

  if (adminAccess === 'forbidden') {
    return (
      <p className="ui-loading" role="status">
        <span className="ui-loading-dot" aria-hidden />
        Redirecting — admin role required…
      </p>
    );
  }

  const roleLabel =
    adminAccess === 'reviewer' ? `reviewer (${adminSession?.reviewerRegion ?? 'region'})` : 'admin';

  return (
    <div className="admin-shell space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-forest-800/10 pb-4">
        <div>
          <p className="text-sm text-ink">
            Signed in as {user?.email ?? user?.displayName ?? roleLabel}
          </p>
          <p className="mt-0.5 text-sm text-ink-muted">{roleLabel}</p>
        </div>
        <button
          type="button"
          onClick={() => {
            void signOut();
          }}
          className="btn btn-ghost"
        >
          Sign out
        </button>
      </div>
      {children}
    </div>
  );
}
