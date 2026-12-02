import { HttpException, HttpStatus } from '@nestjs/common';

export type ApiErrorBody = {
  readonly code: string;
  readonly message: string;
};

export class ApiHttpException extends HttpException {
  constructor(status: HttpStatus, body: ApiErrorBody) {
    super(body, status);
  }
}

export function validationError(message: string): ApiHttpException {
  return new ApiHttpException(HttpStatus.BAD_REQUEST, {
    code: 'VALIDATION_ERROR',
    message,
  });
}

export function notFoundError(message = 'Not found'): ApiHttpException {
  return new ApiHttpException(HttpStatus.NOT_FOUND, {
    code: 'NOT_FOUND',
    message,
  });
}

export function unauthorizedError(message = 'Unauthorized'): ApiHttpException {
  return new ApiHttpException(HttpStatus.UNAUTHORIZED, {
    code: 'UNAUTHORIZED',
    message,
  });
}

export function forbiddenError(message = 'Forbidden'): ApiHttpException {
  return new ApiHttpException(HttpStatus.FORBIDDEN, {
    code: 'FORBIDDEN',
    message,
  });
}

export function serviceUnavailable(message: string): ApiHttpException {
  return new ApiHttpException(HttpStatus.SERVICE_UNAVAILABLE, {
    code: 'SERVICE_UNAVAILABLE',
    message,
  });
}

/** Free watchlist capacity reached (ARCHITECTURE §7 / T5.9). */
export function watchlistLimitError(limit: number): ApiHttpException {
  return new ApiHttpException(HttpStatus.CONFLICT, {
    code: 'WATCHLIST_LIMIT',
    message: `Watchlist limit of ${String(limit)} reached`,
  });
}

/** Generic conflict (e.g. duplicate challenge entry from the same logbook photo). */
export function conflictError(code: string, message: string): ApiHttpException {
  return new ApiHttpException(HttpStatus.CONFLICT, { code, message });
}

/** Sign in with Apple authorization code was invalid/expired; the app should re-prompt. */
export function appleAuthCodeInvalidError(): ApiHttpException {
  return new ApiHttpException(HttpStatus.BAD_REQUEST, {
    code: 'APPLE_AUTH_CODE_INVALID',
    message: 'Sign in with Apple authorization expired. Try again.',
  });
}

/** Apple token revocation failed; the account is left untouched so delete can be retried. */
export function appleRevokeFailedError(): ApiHttpException {
  return new ApiHttpException(HttpStatus.BAD_GATEWAY, {
    code: 'APPLE_REVOKE_FAILED',
    message: 'Could not revoke Sign in with Apple. Your account was not deleted; try again.',
  });
}
