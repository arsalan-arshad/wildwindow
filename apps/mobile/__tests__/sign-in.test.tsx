import React from 'react';
import { act, fireEvent, waitFor } from '@testing-library/react-native';

import { SignInForm } from '@/components/auth/SignInForm';
import ProfileScreen from '../app/(tabs)/profile';
import { AuthClientError } from '@/lib/auth/types';
import { createMockAuthClient } from '../testing/mock-auth-client';
import { renderWithProviders } from '../testing/test-utils';

async function fillAndSubmit(
  view: Awaited<ReturnType<typeof renderWithProviders>>,
  email: string,
  password: string,
): Promise<void> {
  await waitFor(() => {
    expect(view.getByTestId('sign-in-form')).toBeTruthy();
  });

  await act(async () => {
    fireEvent.changeText(view.getByTestId('sign-in-email'), email);
    fireEvent.changeText(view.getByTestId('sign-in-password'), password);
  });

  await waitFor(() => {
    expect(view.getByTestId('sign-in-submit').props.accessibilityState?.disabled).toBe(false);
  });

  await act(async () => {
    fireEvent.press(view.getByTestId('sign-in-submit'));
  });
}

describe('Sign in (T6.7 S-02)', () => {
  it('signs in with email and password via the form', async () => {
    const authClient = createMockAuthClient({ initialUser: null });
    const onSignedIn = jest.fn();

    const view = await renderWithProviders(<SignInForm onSignedIn={onSignedIn} />, {
      authClient,
    });

    await waitFor(() => {
      expect(view.getByTestId('sign-in-form')).toBeTruthy();
    });
    expect(view.getByTestId('sign-in-apple').props.accessibilityState?.disabled).toBeFalsy();
    expect(view.getByTestId('sign-in-google').props.accessibilityState?.disabled).toBeFalsy();

    await fillAndSubmit(view, 'photographer@example.com', 'secret12');

    await waitFor(() => {
      expect(onSignedIn).toHaveBeenCalledTimes(1);
    });
    await expect(authClient.getIdToken()).resolves.toBe('mock-id-token');
  });

  it('shows wrong-credentials on a bad email', async () => {
    const authClient = createMockAuthClient({ initialUser: null });
    const view = await renderWithProviders(<SignInForm />, { authClient });

    await fillAndSubmit(view, 'bad@example.com', 'secret12');

    await waitFor(() => {
      expect(view.getByTestId('sign-in-error')).toBeTruthy();
    });
    expect(view.getByText('Email or password is incorrect.')).toBeTruthy();
  });

  it('creates an account when toggled to create mode', async () => {
    const authClient = createMockAuthClient({ initialUser: null });
    const onSignedIn = jest.fn();
    const view = await renderWithProviders(<SignInForm onSignedIn={onSignedIn} />, {
      authClient,
    });

    await waitFor(() => {
      expect(view.getByTestId('sign-in-form')).toBeTruthy();
    });

    await act(async () => {
      fireEvent.press(view.getByTestId('sign-in-toggle-mode'));
    });

    await fillAndSubmit(view, 'new@example.com', 'secret12');

    await waitFor(() => {
      expect(onSignedIn).toHaveBeenCalledTimes(1);
    });
  });

  it.each([['sign-in-apple'], ['sign-in-google']])(
    'signs in with %s and returns to the caller',
    async (testID) => {
      const authClient = createMockAuthClient({ initialUser: null });
      const onSignedIn = jest.fn();
      const view = await renderWithProviders(<SignInForm onSignedIn={onSignedIn} />, {
        authClient,
      });

      await waitFor(() => {
        expect(view.getByTestId(testID)).toBeTruthy();
      });
      await act(async () => {
        fireEvent.press(view.getByTestId(testID));
      });

      await waitFor(() => {
        expect(onSignedIn).toHaveBeenCalledTimes(1);
      });
      await expect(authClient.getIdToken()).resolves.toBe('mock-id-token');
      expect(view.queryByTestId('sign-in-error')).toBeNull();
    },
  );

  it('shows a clear error and diagnostic code when a provider is not configured', async () => {
    const authClient = createMockAuthClient({
      initialUser: null,
      socialErrors: {
        google: new AuthClientError('provider_not_configured', undefined, 'google:10'),
      },
    });
    const view = await renderWithProviders(<SignInForm />, { authClient });

    await waitFor(() => {
      expect(view.getByTestId('sign-in-google')).toBeTruthy();
    });
    await act(async () => {
      fireEvent.press(view.getByTestId('sign-in-google'));
    });

    await waitFor(() => {
      expect(view.getByTestId('sign-in-error')).toBeTruthy();
    });
    expect(
      view.getByText('That sign-in method is not set up yet. Use email for now.'),
    ).toBeTruthy();
    expect(view.getByTestId('sign-in-error-code').props.children).toBe('Error code: google:10');
  });

  it('surfaces the diagnostic code on unexpected errors but hides it for wrong password', async () => {
    const authClient = createMockAuthClient({
      initialUser: null,
      socialErrors: {
        google: new AuthClientError('unknown', undefined, 'google:8'),
      },
    });
    const view = await renderWithProviders(<SignInForm />, { authClient });

    await waitFor(() => {
      expect(view.getByTestId('sign-in-google')).toBeTruthy();
    });
    await act(async () => {
      fireEvent.press(view.getByTestId('sign-in-google'));
    });

    await waitFor(() => {
      expect(view.getByTestId('sign-in-error-code')).toBeTruthy();
    });
    expect(view.getByTestId('sign-in-error-code').props.children).toBe('Error code: google:8');

    await fillAndSubmit(view, 'bad@example.com', 'secret12');
    await waitFor(() => {
      expect(view.getByText('Email or password is incorrect.')).toBeTruthy();
    });
    expect(view.queryByTestId('sign-in-error-code')).toBeNull();
  });

  it('stays quiet when the user cancels the native sheet', async () => {
    const authClient = createMockAuthClient({
      initialUser: null,
      socialErrors: { apple: new AuthClientError('cancelled') },
    });
    const view = await renderWithProviders(<SignInForm />, { authClient });

    await waitFor(() => {
      expect(view.getByTestId('sign-in-apple')).toBeTruthy();
    });
    await act(async () => {
      fireEvent.press(view.getByTestId('sign-in-apple'));
    });

    expect(view.queryByTestId('sign-in-error')).toBeNull();
  });

  it('hides Apple on platforms that do not offer it (Android)', async () => {
    const authClient = createMockAuthClient({ initialUser: null, socialProviders: ['google'] });
    const view = await renderWithProviders(<SignInForm />, { authClient });

    await waitFor(() => {
      expect(view.getByTestId('sign-in-google')).toBeTruthy();
    });
    expect(view.queryByTestId('sign-in-apple')).toBeNull();
  });

  it('shows the not-configured state when Firebase is missing', async () => {
    const authClient = createMockAuthClient({ configured: false });
    const view = await renderWithProviders(<SignInForm />, { authClient });

    await waitFor(() => {
      expect(view.getByTestId('sign-in-unconfigured')).toBeTruthy();
    });
    expect(view.getByText(/EXPO_PUBLIC_FIREBASE_CONFIG/)).toBeTruthy();
  });

  it('shows sign-out on Profile when signed in', async () => {
    const authClient = createMockAuthClient({
      initialUser: { uid: 'u1', email: 'ada@example.com', displayName: null },
    });
    const view = await renderWithProviders(<ProfileScreen />, { authClient });

    await waitFor(() => {
      expect(view.getByTestId('profile-signed-in')).toBeTruthy();
    });
    expect(view.getByTestId('profile-email').props.children).toBe('ada@example.com');

    await act(async () => {
      fireEvent.press(view.getByTestId('profile-sign-out'));
    });

    await waitFor(() => {
      expect(view.getByTestId('profile-sign-in')).toBeTruthy();
    });
  });
});
