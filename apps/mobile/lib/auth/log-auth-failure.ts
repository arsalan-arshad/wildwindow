import { trackEvent } from '@/lib/analytics';
import type { AuthErrorCode } from '@/lib/auth/types';
import { addAuthFailureBreadcrumb } from '@/lib/sentry';

/**
 * Record a failed sign-in for Sentry breadcrumbs + PostHog.
 * Only `code` and optional `detailCode` — never tokens, emails, or idToken.
 */
export function logAuthFailure(code: AuthErrorCode, detailCode?: string): void {
  addAuthFailureBreadcrumb({
    code,
    ...(detailCode !== undefined ? { detailCode } : {}),
  });
  trackEvent('auth_sign_in_failed', {
    code,
    ...(detailCode !== undefined ? { detailCode } : {}),
  });
}
