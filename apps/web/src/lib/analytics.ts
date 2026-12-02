'use client';

import {
  createAnalytics,
  POSTHOG_EU_HOST,
  type AnalyticsEventName,
  type AnalyticsProperties,
  type SanitizedAnalyticsEvent,
} from '@wildwindow/shared/analytics';
import posthog from 'posthog-js';

let initializedConfig: string | undefined;
let analytics = createAnalytics(null);

function readKey(): string | undefined {
  const key = process.env['NEXT_PUBLIC_POSTHOG_KEY']?.trim();
  return key !== undefined && key.length > 0 ? key : undefined;
}

function readHost(): string {
  return process.env['NEXT_PUBLIC_POSTHOG_HOST']?.trim() || POSTHOG_EU_HOST;
}

/**
 * Browser PostHog (EU) with the shared event allowlist + location scrub (T9.1).
 * Disables autocapture, pageview/pageleave and session recording so only
 * allowlisted `trackEvent` payloads leave the browser.
 */
export function initWebAnalytics(): void {
  if (typeof window === 'undefined') {
    return;
  }
  const key = readKey();
  if (key === undefined) {
    analytics = createAnalytics(null);
    initializedConfig = undefined;
    return;
  }
  const host = readHost();
  const configSignature = `${key}@${host}`;
  if (initializedConfig !== configSignature) {
    posthog.init(key, {
      api_host: host,
      person_profiles: 'identified_only',
      autocapture: false,
      capture_pageview: false,
      capture_pageleave: false,
      disable_session_recording: true,
      persistence: 'memory',
    });
    initializedConfig = configSignature;
  }
  analytics = createAnalytics({
    capture(name: AnalyticsEventName, properties) {
      posthog.capture(name, properties);
    },
  });
}

export function trackEvent(
  name: string,
  properties?: AnalyticsProperties,
): SanitizedAnalyticsEvent | null {
  if (initializedConfig === undefined) {
    initWebAnalytics();
  }
  return analytics.track(name, properties);
}

export function isWebAnalyticsEnabled(): boolean {
  return analytics.isEnabled();
}
