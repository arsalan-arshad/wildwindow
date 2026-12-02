import { createVerify, generateKeyPairSync } from 'node:crypto';

import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import {
  AppleRevokeError,
  appleRevokeConfigFromEnv,
  createAppleClientSecret,
  createAppleRevokeClient,
  type AppleRevokeConfig,
} from './apple-revoke.js';

const BASE = 'http://apple.test';
const NOW = new Date('2026-12-02T12:00:00.000Z');

const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const PEM = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();

const CONFIG: AppleRevokeConfig = {
  teamId: 'TEAM123456',
  keyId: 'KEY1234567',
  privateKey: PEM,
  clientId: 'studio.arsalandev.wildwindow',
};

const server = setupServer();

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' });
});
afterEach(() => {
  server.resetHandlers();
});
afterAll(() => {
  server.close();
});

function client() {
  return createAppleRevokeClient({ config: CONFIG, baseUrl: BASE, now: () => NOW });
}

async function failureOf(promise: Promise<unknown>): Promise<AppleRevokeError> {
  try {
    await promise;
  } catch (error: unknown) {
    if (error instanceof AppleRevokeError) {
      return error;
    }
    throw error;
  }
  throw new Error('expected AppleRevokeError');
}

describe('createAppleClientSecret', () => {
  it('signs an ES256 JWT Apple can verify with the matching public key', () => {
    const jwt = createAppleClientSecret(CONFIG, NOW);
    const [header, payload, signature] = jwt.split('.');
    if (header === undefined || payload === undefined || signature === undefined) {
      throw new Error('expected three JWT segments');
    }

    expect(JSON.parse(Buffer.from(header, 'base64url').toString('utf8'))).toEqual({
      alg: 'ES256',
      kid: 'KEY1234567',
      typ: 'JWT',
    });
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as Record<
      string,
      unknown
    >;
    const iat = Math.floor(NOW.getTime() / 1000);
    expect(claims).toEqual({
      iss: 'TEAM123456',
      iat,
      exp: iat + 300,
      aud: 'https://appleid.apple.com',
      sub: 'studio.arsalandev.wildwindow',
    });

    const ok = createVerify('SHA256')
      .update(`${header}.${payload}`)
      .verify({ key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url'));
    expect(ok).toBe(true);
  });

  it('accepts a single-line key with literal \\n sequences', () => {
    const oneLine = PEM.trim().replace(/\n/g, '\\n');
    expect(() => createAppleClientSecret({ ...CONFIG, privateKey: oneLine }, NOW)).not.toThrow();
  });

  it('throws a typed error for an invalid key without echoing it', () => {
    const error = (() => {
      try {
        createAppleClientSecret({ ...CONFIG, privateKey: 'not-a-key' }, NOW);
      } catch (caught: unknown) {
        return caught;
      }
      return null;
    })();
    expect(error).toBeInstanceOf(AppleRevokeError);
    expect((error as AppleRevokeError).kind).toBe('unavailable');
    expect((error as AppleRevokeError).message).not.toContain('not-a-key');
  });
});

describe('AppleRevokeClient', () => {
  it('exchanges the code then revokes the refresh token', async () => {
    const seen: Array<{ path: string; form: URLSearchParams }> = [];
    server.use(
      http.post(`${BASE}/auth/token`, async ({ request }) => {
        seen.push({ path: '/auth/token', form: new URLSearchParams(await request.text()) });
        return HttpResponse.json({
          access_token: 'access-1',
          refresh_token: 'refresh-1',
          token_type: 'Bearer',
          expires_in: 3600,
          id_token: 'ignored',
        });
      }),
      http.post(`${BASE}/auth/revoke`, async ({ request }) => {
        seen.push({ path: '/auth/revoke', form: new URLSearchParams(await request.text()) });
        return new HttpResponse(null, { status: 200 });
      }),
    );

    await client().revokeWithAuthorizationCode('auth-code-1');

    expect(seen.map((entry) => entry.path)).toEqual(['/auth/token', '/auth/revoke']);
    const [tokenCall, revokeCall] = seen;
    expect(tokenCall?.form.get('grant_type')).toBe('authorization_code');
    expect(tokenCall?.form.get('code')).toBe('auth-code-1');
    expect(tokenCall?.form.get('client_id')).toBe('studio.arsalandev.wildwindow');
    expect(tokenCall?.form.get('client_secret')?.split('.')).toHaveLength(3);
    expect(revokeCall?.form.get('token')).toBe('refresh-1');
    expect(revokeCall?.form.get('token_type_hint')).toBe('refresh_token');
    expect(revokeCall?.form.get('client_id')).toBe('studio.arsalandev.wildwindow');
  });

  it('falls back to the access token when Apple returns no refresh token', async () => {
    let revokeForm: URLSearchParams | undefined;
    server.use(
      http.post(`${BASE}/auth/token`, () => HttpResponse.json({ access_token: 'access-only' })),
      http.post(`${BASE}/auth/revoke`, async ({ request }) => {
        revokeForm = new URLSearchParams(await request.text());
        return new HttpResponse(null, { status: 200 });
      }),
    );

    await client().revokeWithAuthorizationCode('auth-code-2');

    expect(revokeForm?.get('token')).toBe('access-only');
    expect(revokeForm?.get('token_type_hint')).toBe('access_token');
  });

  it('maps invalid_grant to invalid_code and never calls revoke', async () => {
    let revokeCalls = 0;
    server.use(
      http.post(`${BASE}/auth/token`, () =>
        HttpResponse.json({ error: 'invalid_grant' }, { status: 400 }),
      ),
      http.post(`${BASE}/auth/revoke`, () => {
        revokeCalls += 1;
        return new HttpResponse(null, { status: 200 });
      }),
    );

    const error = await failureOf(client().revokeWithAuthorizationCode('expired'));
    expect(error.kind).toBe('invalid_code');
    expect(error.status).toBe(400);
    expect(revokeCalls).toBe(0);
  });

  it('maps a rejected client (invalid_client) to rejected', async () => {
    server.use(
      http.post(`${BASE}/auth/token`, () =>
        HttpResponse.json({ error: 'invalid_client' }, { status: 401 }),
      ),
    );
    const error = await failureOf(client().revokeWithAuthorizationCode('code'));
    expect(error.kind).toBe('rejected');
    expect(error.message).not.toContain('invalid_client');
  });

  it('maps 5xx from revoke to unavailable', async () => {
    server.use(
      http.post(`${BASE}/auth/token`, () => HttpResponse.json({ refresh_token: 'r' })),
      http.post(`${BASE}/auth/revoke`, () => new HttpResponse(null, { status: 503 })),
    );
    const error = await failureOf(client().revokeWithAuthorizationCode('code'));
    expect(error.kind).toBe('unavailable');
  });

  it('maps network failures to unavailable', async () => {
    server.use(http.post(`${BASE}/auth/token`, () => HttpResponse.error()));
    const error = await failureOf(client().revokeWithAuthorizationCode('code'));
    expect(error.kind).toBe('unavailable');
  });

  it('rejects a token response with no token', async () => {
    server.use(http.post(`${BASE}/auth/token`, () => HttpResponse.json({})));
    const error = await failureOf(client().revokeWithAuthorizationCode('code'));
    expect(error.kind).toBe('rejected');
  });
});

describe('appleRevokeConfigFromEnv', () => {
  it('returns null unless all four keys are set', () => {
    expect(appleRevokeConfigFromEnv({})).toBeNull();
    expect(
      appleRevokeConfigFromEnv({ APPLE_TEAM_ID: 't', APPLE_KEY_ID: 'k', APPLE_PRIVATE_KEY: 'p' }),
    ).toBeNull();
  });

  it('maps env keys to config', () => {
    expect(
      appleRevokeConfigFromEnv({
        APPLE_TEAM_ID: 't',
        APPLE_KEY_ID: 'k',
        APPLE_PRIVATE_KEY: 'p',
        APPLE_CLIENT_ID: 'c',
      }),
    ).toEqual({ teamId: 't', keyId: 'k', privateKey: 'p', clientId: 'c' });
  });
});
