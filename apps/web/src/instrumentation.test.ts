import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const initSentry = vi.fn();
const captureRequestError = vi.fn();

vi.mock('./lib/sentry', () => ({
  initSentry: (...args: unknown[]) => initSentry(...args),
  captureRequestError: (...args: unknown[]) => captureRequestError(...args),
}));

describe('Next.js instrumentation (T9.1 / WPO-129)', () => {
  const originalRuntime = process.env['NEXT_RUNTIME'];

  beforeEach(() => {
    vi.resetModules();
    initSentry.mockClear();
    captureRequestError.mockClear();
    process.env['NEXT_RUNTIME'] = 'nodejs';
  });

  afterEach(() => {
    if (originalRuntime === undefined) {
      delete process.env['NEXT_RUNTIME'];
    } else {
      process.env['NEXT_RUNTIME'] = originalRuntime;
    }
  });

  it('initializes Sentry on register() for nodejs runtime', async () => {
    const { register } = await import('./instrumentation');
    await register();
    expect(initSentry).toHaveBeenCalledTimes(1);
  });

  it('forwards onRequestError to Sentry on nodejs runtime', async () => {
    const { onRequestError } = await import('./instrumentation');
    const err = new Error('route-boom');
    const req = { path: '/api/og/forecast', method: 'GET', headers: {} };
    const ctx = {
      routerKind: 'App Router' as const,
      routePath: '/api/og/forecast',
      routeType: 'route' as const,
      revalidateReason: undefined,
    };

    await onRequestError(err, req, ctx);
    expect(captureRequestError).toHaveBeenCalledWith(err, req, ctx);
  });

  it('skips edge runtime without throwing', async () => {
    process.env['NEXT_RUNTIME'] = 'edge';
    const { register, onRequestError } = await import('./instrumentation');
    await register();
    await onRequestError(
      new Error('edge'),
      { path: '/', method: 'GET', headers: {} },
      {
        routerKind: 'App Router',
        routePath: '/',
        routeType: 'render',
        revalidateReason: undefined,
      },
    );
    expect(initSentry).not.toHaveBeenCalled();
    expect(captureRequestError).not.toHaveBeenCalled();
  });
});
