'use client';

import { useEffect } from 'react';

import { initWebAnalytics } from '@/lib/analytics';
import { initSentry } from '@/lib/sentry';

// Bootstrap browser Sentry + PostHog eagerly before React hydration / first paint.
// Next 15.2 does not yet support `instrumentation-client.ts` (added in 15.3).
if (typeof window !== 'undefined') {
  initSentry();
  initWebAnalytics();
}

/**
 * Client-side Sentry + PostHog bootstrap (T9.1). No-op when public keys unset.
 */
export function ObservabilityProvider({ children }: { readonly children: React.ReactNode }) {
  useEffect(() => {
    initSentry();
    initWebAnalytics();
  }, []);

  return <>{children}</>;
}
