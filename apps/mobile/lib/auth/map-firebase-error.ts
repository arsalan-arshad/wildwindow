import { AuthClientError, type AuthErrorCode } from '@/lib/auth/types';

function readFirebaseCode(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) {
    return undefined;
  }
  if (!('code' in error)) {
    return undefined;
  }
  const code = error.code;
  return typeof code === 'string' ? code : undefined;
}

/**
 * Map Firebase Auth error codes to stable UI codes (no PII in messages).
 */
export function mapFirebaseAuthError(error: unknown): AuthClientError {
  if (error instanceof AuthClientError) {
    return error;
  }

  const firebaseCode = readFirebaseCode(error);
  let code: AuthErrorCode = 'unknown';

  switch (firebaseCode) {
    case 'auth/invalid-email':
    case 'auth/missing-email':
      code = 'invalid_email';
      break;
    case 'auth/weak-password':
      code = 'weak_password';
      break;
    case 'auth/wrong-password':
    case 'auth/user-not-found':
    case 'auth/invalid-credential':
    case 'auth/invalid-login-credentials':
      code = 'wrong_credentials';
      break;
    case 'auth/email-already-in-use':
      code = 'email_in_use';
      break;
    case 'auth/too-many-requests':
      code = 'too_many_requests';
      break;
    case 'auth/network-request-failed':
      code = 'network';
      break;
    case 'auth/operation-not-allowed':
    case 'auth/configuration-not-found':
    case 'auth/app-not-authorized':
    case 'auth/unauthorized-domain':
    case 'auth/invalid-api-key':
      code = 'not_configured';
      break;
    case 'auth/account-exists-with-different-credential':
      code = 'email_in_use';
      break;
    default:
      code = 'unknown';
  }

  const detailCode = firebaseCode !== undefined ? `firebase:${firebaseCode}` : undefined;
  return new AuthClientError(code, undefined, detailCode);
}
