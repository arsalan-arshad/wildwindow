import {
  createFirebaseAuthClient,
  resetDefaultAuthClientForTests,
} from '@/lib/auth/firebase-auth-client';
import { AuthClientError } from '@/lib/auth/types';
import type { SocialTokenSource } from '@/lib/auth/social-credentials';

const mockSignInWithCredential = jest.fn<
  Promise<{ user: { uid: string; email: string | null; displayName: string | null } }>,
  [unknown, unknown]
>();
const mockCaptureException = jest.fn<void, [unknown, Record<string, unknown> | undefined]>();
const mockAddAuthFailureBreadcrumb = jest.fn<
  void,
  [{ readonly code: string; readonly detailCode?: string }]
>();

jest.mock('firebase/app', () => ({
  getApps: () => [{ name: '[DEFAULT]' }],
  initializeApp: jest.fn(),
}));

jest.mock('firebase/auth', () => ({
  GoogleAuthProvider: {
    credential: (idToken: string) => ({ providerId: 'google.com', idToken }),
  },
  OAuthProvider: class {
    providerId: string;
    constructor(id: string) {
      this.providerId = id;
    }
    credential(opts: unknown) {
      return { providerId: this.providerId, opts };
    }
  },
  getAuth: () => ({ currentUser: null }),
  initializeAuth: () => ({ currentUser: null }),
  onAuthStateChanged: () => () => undefined,
  signInWithCredential: (auth: unknown, cred: unknown) => mockSignInWithCredential(auth, cred),
  signInWithEmailAndPassword: jest.fn(),
  createUserWithEmailAndPassword: jest.fn(),
  signOut: jest.fn(),
}));

jest.mock('@/lib/sentry', () => ({
  captureException: (error: unknown, context?: Record<string, unknown>) =>
    mockCaptureException(error, context),
  addAuthFailureBreadcrumb: (failure: { readonly code: string; readonly detailCode?: string }) =>
    mockAddAuthFailureBreadcrumb(failure),
}));

const VALID_CONFIG = JSON.stringify({
  apiKey: 'AIzaSyTest',
  authDomain: 'wildwindow.firebaseapp.com',
  projectId: 'wildwindow',
  appId: '1:123:web:abc',
});

async function errorOf(promise: Promise<unknown>): Promise<AuthClientError> {
  try {
    await promise;
    throw new Error('Expected promise to reject');
  } catch (error: unknown) {
    if (error instanceof AuthClientError) {
      return error;
    }
    throw error;
  }
}

describe('createFirebaseAuthClient signInWithProvider (WPO-128)', () => {
  const originalConfig = process.env['EXPO_PUBLIC_FIREBASE_CONFIG'];

  beforeEach(() => {
    jest.clearAllMocks();
    resetDefaultAuthClientForTests();
    process.env['EXPO_PUBLIC_FIREBASE_CONFIG'] = VALID_CONFIG;
  });

  afterAll(() => {
    if (originalConfig === undefined) {
      Reflect.deleteProperty(process.env, 'EXPO_PUBLIC_FIREBASE_CONFIG');
    } else {
      process.env['EXPO_PUBLIC_FIREBASE_CONFIG'] = originalConfig;
    }
  });

  function makeClient(google: SocialTokenSource['google']) {
    const client = createFirebaseAuthClient({
      apple: async () => ({ idToken: 'apple-token' }),
      google,
    });
    if (client === null) {
      throw new Error('Expected configured Firebase client');
    }
    return client;
  }

  it('maps Firebase auth/invalid-credential on Google sign-in to provider_not_configured instead of wrong_credentials', async () => {
    mockSignInWithCredential.mockRejectedValueOnce({ code: 'auth/invalid-credential' });
    const client = makeClient(async () => ({ idToken: 'google-id-token' }));

    const err = await errorOf(client.signInWithProvider('google'));
    expect(err.code).toBe('provider_not_configured');
    expect(err.detailCode).toBe('firebase:auth/invalid-credential');
    expect(mockAddAuthFailureBreadcrumb).toHaveBeenCalledWith({
      code: 'provider_not_configured',
      detailCode: 'firebase:auth/invalid-credential',
    });
    expect(mockCaptureException).toHaveBeenCalledWith(err, {
      provider: 'google',
      stage: 'firebase',
      authErrorCode: 'provider_not_configured',
      detailCode: 'firebase:auth/invalid-credential',
    });
  });

  it('maps Firebase auth/operation-not-allowed on Google sign-in with detailCode', async () => {
    mockSignInWithCredential.mockRejectedValueOnce({ code: 'auth/operation-not-allowed' });
    const client = makeClient(async () => ({ idToken: 'google-id-token' }));

    const err = await errorOf(client.signInWithProvider('google'));
    expect(err.code).toBe('provider_not_configured');
    expect(err.detailCode).toBe('firebase:auth/operation-not-allowed');
  });

  it('reports native Google DEVELOPER_ERROR to Sentry and preserves detailCode', async () => {
    const nativeErr = new AuthClientError('provider_not_configured', undefined, 'google:10');
    const client = makeClient(async () => {
      throw nativeErr;
    });

    const err = await errorOf(client.signInWithProvider('google'));
    expect(err).toBe(nativeErr);
    expect(mockAddAuthFailureBreadcrumb).toHaveBeenCalledWith({
      code: 'provider_not_configured',
      detailCode: 'google:10',
    });
    expect(mockCaptureException).toHaveBeenCalledWith(nativeErr, {
      provider: 'google',
      stage: 'native',
      authErrorCode: 'provider_not_configured',
      detailCode: 'google:10',
    });
  });

  it('does not report user cancellation to Sentry', async () => {
    const client = makeClient(async () => {
      throw new AuthClientError('cancelled');
    });

    const err = await errorOf(client.signInWithProvider('google'));
    expect(err.code).toBe('cancelled');
    expect(mockAddAuthFailureBreadcrumb).not.toHaveBeenCalled();
    expect(mockCaptureException).not.toHaveBeenCalled();
  });
});
