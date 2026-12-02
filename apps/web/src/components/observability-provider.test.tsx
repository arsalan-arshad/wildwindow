import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const initSentry = vi.fn();
const initWebAnalytics = vi.fn();

vi.mock('@/lib/sentry', () => ({
  initSentry: (...args: unknown[]) => initSentry(...args),
}));

vi.mock('@/lib/analytics', () => ({
  initWebAnalytics: (...args: unknown[]) => initWebAnalytics(...args),
}));

describe('ObservabilityProvider (WPO-129)', () => {
  beforeEach(() => {
    vi.resetModules();
    initSentry.mockClear();
    initWebAnalytics.mockClear();
  });

  it('initializes Sentry and PostHog eagerly on client module load before first paint', async () => {
    const { ObservabilityProvider } = await import('./observability-provider');

    expect(initSentry).toHaveBeenCalledTimes(1);
    expect(initWebAnalytics).toHaveBeenCalledTimes(1);

    render(
      <ObservabilityProvider>
        <div>ready</div>
      </ObservabilityProvider>,
    );

    expect(initSentry).toHaveBeenCalledTimes(2);
    expect(initWebAnalytics).toHaveBeenCalledTimes(2);
  });
});
