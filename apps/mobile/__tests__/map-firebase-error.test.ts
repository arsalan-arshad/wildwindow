import { mapFirebaseAuthError } from '@/lib/auth/map-firebase-error';
import { AuthClientError, sanitizeAuthDetailCode } from '@/lib/auth/types';

describe('mapFirebaseAuthError', () => {
  it('passes through AuthClientError', () => {
    const err = new AuthClientError('network');
    expect(mapFirebaseAuthError(err)).toBe(err);
  });

  it.each([
    ['auth/invalid-email', 'invalid_email'],
    ['auth/weak-password', 'weak_password'],
    ['auth/wrong-password', 'wrong_credentials'],
    ['auth/user-not-found', 'wrong_credentials'],
    ['auth/invalid-credential', 'wrong_credentials'],
    ['auth/email-already-in-use', 'email_in_use'],
    ['auth/too-many-requests', 'too_many_requests'],
    ['auth/network-request-failed', 'network'],
    ['auth/operation-not-allowed', 'not_configured'],
    ['auth/app-not-authorized', 'not_configured'],
    ['auth/unauthorized-domain', 'not_configured'],
    ['auth/invalid-api-key', 'not_configured'],
    ['auth/something-else', 'unknown'],
  ] as const)('maps %s → %s with non-PII detailCode', (firebaseCode, expected) => {
    const mapped = mapFirebaseAuthError({ code: firebaseCode });
    expect(mapped.code).toBe(expected);
    expect(mapped.detailCode).toBe(`firebase:${firebaseCode}`);
  });

  it('maps unknown shapes to unknown without detailCode', () => {
    const fromString = mapFirebaseAuthError('boom');
    expect(fromString.code).toBe('unknown');
    expect(fromString.detailCode).toBeUndefined();
    const fromNull = mapFirebaseAuthError(null);
    expect(fromNull.code).toBe('unknown');
    expect(fromNull.detailCode).toBeUndefined();
  });
});

describe('sanitizeAuthDetailCode', () => {
  it('accepts short safe diagnostic identifiers', () => {
    expect(sanitizeAuthDetailCode('google:10')).toBe('google:10');
    expect(sanitizeAuthDetailCode('firebase:auth/invalid-credential')).toBe(
      'firebase:auth/invalid-credential',
    );
  });

  it('drops strings that look like emails, messages, coordinates, or tokens', () => {
    expect(sanitizeAuthDetailCode('user@example.com')).toBeUndefined();
    expect(sanitizeAuthDetailCode('Something went wrong here')).toBeUndefined();
    expect(sanitizeAuthDetailCode('55.9533,-3.1883')).toBeUndefined();
    expect(sanitizeAuthDetailCode('a'.repeat(65))).toBeUndefined();
    expect(sanitizeAuthDetailCode('')).toBeUndefined();
  });
});
