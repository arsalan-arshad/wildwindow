import type { Instrumentation } from 'next';

/**
 * Next.js instrumentation hook — init Sentry on the Node runtime and forward
 * unhandled Server Component / Route Handler errors (T9.1).
 * https://nextjs.org/docs/app/building-your-application/optimizing/instrumentation
 */
export async function register(): Promise<void> {
  if (process.env['NEXT_RUNTIME'] === 'nodejs' || process.env['NEXT_RUNTIME'] === undefined) {
    const { initSentry } = await import('./lib/sentry');
    initSentry();
  }
}

export const onRequestError: Instrumentation.onRequestError = async (
  error,
  request,
  errorContext,
) => {
  if (process.env['NEXT_RUNTIME'] === 'nodejs' || process.env['NEXT_RUNTIME'] === undefined) {
    const { captureRequestError } = await import('./lib/sentry');
    await captureRequestError(error, request, errorContext);
  }
};
