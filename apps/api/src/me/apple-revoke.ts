import { createPrivateKey, createSign } from 'node:crypto';

import { z } from 'zod';

/**
 * Sign in with Apple token revocation (App Store guideline 5.1.1(v)).
 *
 * Flow: the app obtains a fresh `authorizationCode` from Sign in with Apple at delete
 * time; we exchange it at `/auth/token` (single use, ~5 min) for a refresh token and
 * revoke that at `/auth/revoke`. Secrets come from env only and are never logged.
 */

const APPLE_BASE_URL = 'https://appleid.apple.com';
const CLIENT_SECRET_TTL_SECONDS = 5 * 60;

export type AppleRevokeFailureKind = 'invalid_code' | 'rejected' | 'unavailable';

/** Typed failure from the Apple token endpoints. Never carries Apple response bodies. */
export class AppleRevokeError extends Error {
  readonly kind: AppleRevokeFailureKind;
  readonly status: number | undefined;

  constructor(kind: AppleRevokeFailureKind, message: string, status?: number) {
    super(message);
    this.name = 'AppleRevokeError';
    this.kind = kind;
    this.status = status;
  }
}

export type AppleRevokeConfig = {
  readonly teamId: string;
  readonly keyId: string;
  /** PEM contents of the .p8 key; literal `\n` sequences are expanded. */
  readonly privateKey: string;
  /** Bundle ID (native flow) or Services ID (web flow). */
  readonly clientId: string;
};

export type AppleRevokeClient = {
  /** Exchange a Sign in with Apple authorization code and revoke the resulting token. */
  revokeWithAuthorizationCode: (authorizationCode: string) => Promise<void>;
};

export type AppleRevokeClientOptions = {
  readonly config: AppleRevokeConfig;
  readonly fetch?: typeof fetch;
  readonly now?: () => Date;
  readonly baseUrl?: string;
};

/** Nest DI token; value is `AppleRevokeClient | null` (null when env is incomplete). */
export const APPLE_REVOKE_CLIENT = Symbol('WW_APPLE_REVOKE_CLIENT');

const TokenResponseSchema = z.object({
  access_token: z.string().min(1).optional(),
  refresh_token: z.string().min(1).optional(),
});

const ErrorResponseSchema = z.object({ error: z.string().optional() });

function base64Url(input: Buffer | string): string {
  return Buffer.from(input).toString('base64url');
}

export function normalizeApplePrivateKey(raw: string): string {
  return raw.replace(/\\n/g, '\n').trim();
}

/** ES256 client secret JWT (Apple "client_secret"); exp is short-lived and minted per call. */
export function createAppleClientSecret(config: AppleRevokeConfig, now: Date): string {
  const issuedAt = Math.floor(now.getTime() / 1000);
  const header = { alg: 'ES256', kid: config.keyId, typ: 'JWT' };
  const payload = {
    iss: config.teamId,
    iat: issuedAt,
    exp: issuedAt + CLIENT_SECRET_TTL_SECONDS,
    aud: APPLE_BASE_URL,
    sub: config.clientId,
  };
  const signingInput = `${base64Url(JSON.stringify(header))}.${base64Url(JSON.stringify(payload))}`;
  let signature: Buffer;
  try {
    const key = createPrivateKey(normalizeApplePrivateKey(config.privateKey));
    signature = createSign('SHA256').update(signingInput).sign({ key, dsaEncoding: 'ieee-p1363' });
  } catch {
    throw new AppleRevokeError('unavailable', 'APPLE_PRIVATE_KEY is not a valid ES256 .p8 key');
  }
  return `${signingInput}.${base64Url(signature)}`;
}

export function createAppleRevokeClient(options: AppleRevokeClientOptions): AppleRevokeClient {
  const fetcher = options.fetch ?? fetch;
  const now = options.now ?? (() => new Date());
  const baseUrl = (options.baseUrl ?? APPLE_BASE_URL).replace(/\/+$/, '');
  const { config } = options;

  async function postForm(path: string, form: Record<string, string>): Promise<Response> {
    try {
      return await fetcher(`${baseUrl}${path}`, {
        method: 'POST',
        headers: {
          accept: 'application/json',
          'content-type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams(form).toString(),
      });
    } catch {
      throw new AppleRevokeError('unavailable', 'Apple token endpoint is unreachable');
    }
  }

  async function failureFor(response: Response, endpoint: string): Promise<AppleRevokeError> {
    const parsed = ErrorResponseSchema.safeParse(await response.json().catch(() => null));
    const error = parsed.success ? parsed.data.error : undefined;
    if (response.status === 400 && (error === 'invalid_grant' || error === 'invalid_request')) {
      return new AppleRevokeError(
        'invalid_code',
        `Apple ${endpoint} rejected the authorization code`,
        response.status,
      );
    }
    if (response.status >= 500 || response.status === 429) {
      return new AppleRevokeError(
        'unavailable',
        `Apple ${endpoint} returned ${String(response.status)}`,
        response.status,
      );
    }
    return new AppleRevokeError(
      'rejected',
      `Apple ${endpoint} returned ${String(response.status)}`,
      response.status,
    );
  }

  return {
    async revokeWithAuthorizationCode(authorizationCode) {
      const clientSecret = createAppleClientSecret(config, now());

      const tokenResponse = await postForm('/auth/token', {
        client_id: config.clientId,
        client_secret: clientSecret,
        code: authorizationCode,
        grant_type: 'authorization_code',
      });
      if (!tokenResponse.ok) {
        throw await failureFor(tokenResponse, '/auth/token');
      }
      const tokens = TokenResponseSchema.safeParse(await tokenResponse.json().catch(() => null));
      if (!tokens.success) {
        throw new AppleRevokeError('rejected', 'Apple /auth/token returned an unexpected body');
      }

      const refresh = tokens.data.refresh_token;
      const access = tokens.data.access_token;
      const token = refresh ?? access;
      if (token === undefined) {
        throw new AppleRevokeError('rejected', 'Apple /auth/token returned no token to revoke');
      }

      const revokeResponse = await postForm('/auth/revoke', {
        client_id: config.clientId,
        client_secret: clientSecret,
        token,
        token_type_hint: refresh !== undefined ? 'refresh_token' : 'access_token',
      });
      if (!revokeResponse.ok) {
        throw await failureFor(revokeResponse, '/auth/revoke');
      }
    },
  };
}

/** Build a client from validated env; null when any required key is missing. */
export function appleRevokeConfigFromEnv(env: {
  readonly APPLE_TEAM_ID?: string | undefined;
  readonly APPLE_KEY_ID?: string | undefined;
  readonly APPLE_PRIVATE_KEY?: string | undefined;
  readonly APPLE_CLIENT_ID?: string | undefined;
}): AppleRevokeConfig | null {
  const { APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY, APPLE_CLIENT_ID } = env;
  if (
    APPLE_TEAM_ID === undefined ||
    APPLE_KEY_ID === undefined ||
    APPLE_PRIVATE_KEY === undefined ||
    APPLE_CLIENT_ID === undefined
  ) {
    return null;
  }
  return {
    teamId: APPLE_TEAM_ID,
    keyId: APPLE_KEY_ID,
    privateKey: APPLE_PRIVATE_KEY,
    clientId: APPLE_CLIENT_ID,
  };
}
