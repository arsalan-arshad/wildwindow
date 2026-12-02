/**
 * Auth types for S-02 (T6.7). Firebase is identity-only; tokens go to Nest as Bearer.
 */

export type AuthUser = {
  readonly uid: string;
  readonly email: string | null;
  readonly displayName: string | null;
};

export type AuthStatus = 'loading' | 'signed_out' | 'signed_in' | 'unavailable';

/** Stable error codes shown in the UI (never raw Firebase messages with PII). */
export type AuthErrorCode =
  | 'not_configured'
  | 'invalid_email'
  | 'weak_password'
  | 'wrong_credentials'
  | 'email_in_use'
  | 'too_many_requests'
  | 'network'
  | 'provider_unavailable'
  | 'provider_not_configured'
  | 'cancelled'
  | 'apple_account_mismatch'
  | 'unknown';

export type SocialProvider = 'apple' | 'google';

/** Safe diagnostic code allowlist: short identifier only (never emails, tokens, messages, or coordinates). */
const SAFE_DETAIL_CODE_RE = /^[A-Za-z0-9_./:-]{1,64}$/;

export function sanitizeAuthDetailCode(raw: string | undefined): string | undefined {
  if (raw === undefined) {
    return undefined;
  }
  const trimmed = raw.trim();
  return SAFE_DETAIL_CODE_RE.test(trimmed) ? trimmed : undefined;
}

export class AuthClientError extends Error {
  readonly code: AuthErrorCode;
  /**
   * Non-PII diagnostic code from the native SDK or Firebase
   * (for example `google:10`, `google:12500`, `firebase:auth/invalid-credential`).
   */
  readonly detailCode: string | undefined;

  constructor(code: AuthErrorCode, message?: string, detailCode?: string) {
    super(message ?? code);
    this.name = 'AuthClientError';
    this.code = code;
    this.detailCode = sanitizeAuthDetailCode(detailCode);
  }
}

/**
 * Injectable auth surface so tests never touch the real Firebase SDK.
 * Production wraps Firebase JS Auth (email/password); Apple and Google get native ID tokens first (EAS build).
 */
export type AuthClient = {
  readonly configured: boolean;
  subscribe: (listener: (user: AuthUser | null) => void) => () => void;
  getIdToken: () => Promise<string | undefined>;
  signInWithEmailPassword: (email: string, password: string) => Promise<AuthUser>;
  createAccountWithEmailPassword: (email: string, password: string) => Promise<AuthUser>;
  /** Social providers offered on this platform; the buttons render from this list. */
  readonly socialProviders: readonly SocialProvider[];
  signInWithProvider: (provider: SocialProvider) => Promise<AuthUser>;
  /**
   * Account deletion: when the signed-in user has a Sign in with Apple provider, prompts Apple
   * again and returns a fresh single-use `authorizationCode` for server-side token revocation.
   * Returns null when there is no Apple provider (nothing to revoke).
   */
  getAppleRevocationCode: () => Promise<string | null>;
  signOut: () => Promise<void>;
};

export type AuthState = {
  readonly status: AuthStatus;
  readonly user: AuthUser | null;
};
