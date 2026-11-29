'use client';

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import type { AdminSession } from '@wildwindow/shared/api';
import { createApiClient, type ApiClient } from '@wildwindow/shared/client';

import { tryGetApiBaseUrl } from '@/lib/api';
import { getDefaultAuthClient, unavailableAuthClient } from '@/lib/auth/firebase-auth-client';
import type { AuthClient, AuthUser } from '@/lib/auth/types';

export type AdminAccess =
  'loading' | 'signed_out' | 'forbidden' | 'admin' | 'reviewer' | 'unavailable';

type AuthContextValue = {
  readonly authConfigured: boolean;
  readonly user: AuthUser | null;
  readonly authReady: boolean;
  readonly adminAccess: AdminAccess;
  /** Present when adminAccess is admin or reviewer. */
  readonly adminSession: AdminSession | null;
  readonly apiClient: ApiClient | null;
  readonly signInWithEmailPassword: (email: string, password: string) => Promise<void>;
  readonly signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export type AuthProviderProps = {
  readonly children: ReactNode;
  /** Injectable for tests. Defaults to Firebase (or unavailable stub). */
  readonly authClient?: AuthClient;
  /** Injectable API base URL for tests. */
  readonly apiBaseUrl?: string | null;
};

export function AuthProvider({ children, authClient, apiBaseUrl }: AuthProviderProps) {
  const client = useMemo(
    () => authClient ?? getDefaultAuthClient() ?? unavailableAuthClient(),
    [authClient],
  );

  const resolvedBaseUrl = useMemo(() => {
    if (apiBaseUrl !== undefined) {
      return apiBaseUrl;
    }
    return tryGetApiBaseUrl();
  }, [apiBaseUrl]);

  const [user, setUser] = useState<AuthUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [adminAccess, setAdminAccess] = useState<AdminAccess>('loading');
  const [adminSession, setAdminSession] = useState<AdminSession | null>(null);

  const apiClient = useMemo(() => {
    if (resolvedBaseUrl === null) {
      return null;
    }
    return createApiClient({
      baseUrl: resolvedBaseUrl,
      getToken: () => client.getIdToken(),
    });
  }, [client, resolvedBaseUrl]);

  useEffect(() => {
    const unsubscribe = client.subscribe((next) => {
      setUser(next);
      setAuthReady(true);
    });
    return unsubscribe;
  }, [client]);

  useEffect(() => {
    if (!authReady) {
      setAdminAccess('loading');
      setAdminSession(null);
      return;
    }

    if (!client.configured || resolvedBaseUrl === null || apiClient === null) {
      setAdminAccess('unavailable');
      setAdminSession(null);
      return;
    }

    if (user === null) {
      setAdminAccess('signed_out');
      setAdminSession(null);
      return;
    }

    let cancelled = false;
    setAdminAccess('loading');
    setAdminSession(null);

    void (async () => {
      try {
        const session = await apiClient.admin.session();
        if (!cancelled) {
          setAdminSession(session);
          setAdminAccess(session.role === 'reviewer' ? 'reviewer' : 'admin');
        }
      } catch {
        if (!cancelled) {
          setAdminSession(null);
          setAdminAccess('forbidden');
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, user, client.configured, resolvedBaseUrl, apiClient]);

  const value = useMemo<AuthContextValue>(
    () => ({
      authConfigured: client.configured,
      user,
      authReady,
      adminAccess,
      adminSession,
      apiClient,
      async signInWithEmailPassword(email, password) {
        await client.signInWithEmailPassword(email, password);
      },
      async signOut() {
        await client.signOut();
      },
    }),
    [client, user, authReady, adminAccess, adminSession, apiClient],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (ctx === null) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
