import { Platform } from 'react-native';

import { AuthClientError } from '@/lib/auth/types';
import {
  appleRevocationCodeFor,
  requestAppleRevocationCredential,
  requestAppleTokens,
  requestGoogleTokens,
  socialProvidersForPlatform,
} from '@/lib/auth/social-credentials';

const mockApple = {
  isAvailableAsync: jest.fn<Promise<boolean>, []>(),
  signInAsync: jest.fn<
    Promise<{ identityToken?: string | null; authorizationCode?: string | null; user?: string }>,
    [unknown]
  >(),
  AppleAuthenticationScope: { FULL_NAME: 0, EMAIL: 1 },
};

const mockGoogle = {
  configure: jest.fn<void, [unknown]>(),
  hasPlayServices: jest.fn<Promise<boolean>, [unknown]>(),
  signIn: jest.fn<Promise<unknown>, []>(),
};

jest.mock('expo-apple-authentication', () => ({
  __esModule: true,
  isAvailableAsync: () => mockApple.isAvailableAsync(),
  signInAsync: (options: unknown) => mockApple.signInAsync(options),
  AppleAuthenticationScope: { FULL_NAME: 0, EMAIL: 1 },
}));

jest.mock('expo-crypto', () => ({
  __esModule: true,
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  getRandomBytes: () => new Uint8Array(32).fill(1),
  digestStringAsync: async (_algo: string, value: string) => `sha256(${value})`,
}));

jest.mock('@react-native-google-signin/google-signin', () => ({
  __esModule: true,
  GoogleSignin: {
    configure: (options: unknown) => mockGoogle.configure(options),
    hasPlayServices: (options: unknown) => mockGoogle.hasPlayServices(options),
    signIn: () => mockGoogle.signIn(),
  },
  statusCodes: {
    SIGN_IN_CANCELLED: 'SIGN_IN_CANCELLED',
    PLAY_SERVICES_NOT_AVAILABLE: 'PLAY_SERVICES_NOT_AVAILABLE',
  },
}));

async function codeOf(promise: Promise<unknown>): Promise<string | undefined> {
  try {
    await promise;
    return undefined;
  } catch (error: unknown) {
    return error instanceof AuthClientError ? error.code : 'not-auth-error';
  }
}

beforeEach(() => {
  jest.clearAllMocks();
  delete process.env['EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID'];
});

describe('socialProvidersForPlatform', () => {
  it('offers Apple only on iOS and Google on iOS and Android', () => {
    expect(socialProvidersForPlatform('ios')).toEqual(['apple', 'google']);
    expect(socialProvidersForPlatform('android')).toEqual(['google']);
    expect(socialProvidersForPlatform('web')).toEqual([]);
  });
});

describe('requestAppleTokens', () => {
  it('sends the hashed nonce to Apple and returns the raw nonce for Firebase', async () => {
    mockApple.isAvailableAsync.mockResolvedValue(true);
    mockApple.signInAsync.mockResolvedValue({ identityToken: 'apple-jwt' });

    const tokens = await requestAppleTokens();

    expect(tokens.idToken).toBe('apple-jwt');
    expect(tokens.rawNonce).toBe('01'.repeat(32));
    expect(mockApple.signInAsync).toHaveBeenCalledWith(
      expect.objectContaining({ nonce: `sha256(${'01'.repeat(32)})` }),
    );
  });

  it('maps a cancelled sheet to "cancelled"', async () => {
    mockApple.isAvailableAsync.mockResolvedValue(true);
    mockApple.signInAsync.mockRejectedValue(
      Object.assign(new Error('x'), { code: 'ERR_REQUEST_CANCELED' }),
    );
    await expect(codeOf(requestAppleTokens())).resolves.toBe('cancelled');
  });

  it('reports provider_unavailable when Sign in with Apple is not available', async () => {
    mockApple.isAvailableAsync.mockResolvedValue(false);
    await expect(codeOf(requestAppleTokens())).resolves.toBe('provider_unavailable');
  });
});

describe('requestAppleRevocationCredential', () => {
  it('returns the single-use authorization code and Apple user id', async () => {
    mockApple.isAvailableAsync.mockResolvedValue(true);
    mockApple.signInAsync.mockResolvedValue({ authorizationCode: 'code-1', user: 'apple-sub' });

    await expect(requestAppleRevocationCredential()).resolves.toEqual({
      authorizationCode: 'code-1',
      appleUserId: 'apple-sub',
    });
  });

  it('maps a cancelled sheet to "cancelled" and a missing code to "unknown"', async () => {
    mockApple.isAvailableAsync.mockResolvedValue(true);
    mockApple.signInAsync.mockRejectedValueOnce(
      Object.assign(new Error('x'), { code: 'ERR_REQUEST_CANCELED' }),
    );
    await expect(codeOf(requestAppleRevocationCredential())).resolves.toBe('cancelled');

    mockApple.signInAsync.mockResolvedValueOnce({ authorizationCode: null, user: 'apple-sub' });
    await expect(codeOf(requestAppleRevocationCredential())).resolves.toBe('unknown');
  });
});

describe('appleRevocationCodeFor', () => {
  const credential = { authorizationCode: 'code-2', appleUserId: 'apple-sub' };

  it('returns null without prompting when the user has no Apple provider', async () => {
    const request = jest.fn(async () => credential);
    await expect(
      appleRevocationCodeFor([{ providerId: 'google.com', uid: 'g' }], request),
    ).resolves.toBeNull();
    await expect(appleRevocationCodeFor([], request)).resolves.toBeNull();
    expect(request).not.toHaveBeenCalled();
  });

  it('returns the code when the Apple user matches the linked provider', async () => {
    await expect(
      appleRevocationCodeFor(
        [{ providerId: 'apple.com', uid: 'apple-sub' }],
        async () => credential,
      ),
    ).resolves.toBe('code-2');
  });

  it('rejects a different Apple ID than the linked one', async () => {
    await expect(
      codeOf(
        appleRevocationCodeFor([{ providerId: 'apple.com', uid: 'other' }], async () => credential),
      ),
    ).resolves.toBe('apple_account_mismatch');
  });
});

describe('requestGoogleTokens', () => {
  it('returns the Google ID token and passes the web client id when set', async () => {
    process.env['EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID'] = 'web-client.apps.googleusercontent.com';
    mockGoogle.hasPlayServices.mockResolvedValue(true);
    mockGoogle.signIn.mockResolvedValue({ type: 'success', data: { idToken: 'google-jwt' } });

    await expect(requestGoogleTokens()).resolves.toEqual({ idToken: 'google-jwt' });
    expect(mockGoogle.configure).toHaveBeenCalledWith({
      webClientId: 'web-client.apps.googleusercontent.com',
    });
  });

  it('maps a cancelled response to "cancelled"', async () => {
    process.env['EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID'] = 'web-client.apps.googleusercontent.com';
    mockGoogle.hasPlayServices.mockResolvedValue(true);
    mockGoogle.signIn.mockResolvedValue({ type: 'cancelled', data: null });
    await expect(codeOf(requestGoogleTokens())).resolves.toBe('cancelled');
  });

  it('reports provider_not_configured when Google returns no ID token', async () => {
    process.env['EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID'] = 'web-client.apps.googleusercontent.com';
    mockGoogle.hasPlayServices.mockResolvedValue(true);
    mockGoogle.signIn.mockResolvedValue({ type: 'success', data: { idToken: null } });
    await expect(codeOf(requestGoogleTokens())).resolves.toBe('provider_not_configured');
  });
});

describe('requestGoogleTokens on Android without a web client id', () => {
  it('fails with provider_not_configured before opening the native sheet', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    try {
      await expect(codeOf(requestGoogleTokens())).resolves.toBe('provider_not_configured');
      expect(mockGoogle.signIn).not.toHaveBeenCalled();
    } finally {
      jest.restoreAllMocks();
    }
  });
});
