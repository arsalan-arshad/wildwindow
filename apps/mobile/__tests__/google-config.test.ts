import { Platform } from 'react-native';

import {
  readGoogleWebClientId,
  resetAndroidGoogleWebClientIdWarningForTests,
  warnIfAndroidGoogleWebClientIdMissing,
} from '@/lib/auth/google-config';

describe('google-config (WPO-136)', () => {
  const originalClientId = process.env['EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID'];
  const originalOs = Platform.OS;
  const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => undefined);

  afterEach(() => {
    resetAndroidGoogleWebClientIdWarningForTests();
    warnSpy.mockClear();
    if (originalClientId === undefined) {
      Reflect.deleteProperty(process.env, 'EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID');
    } else {
      process.env['EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID'] = originalClientId;
    }
    Object.defineProperty(Platform, 'OS', { configurable: true, value: originalOs });
  });

  afterAll(() => {
    warnSpy.mockRestore();
  });

  it('reads a trimmed web client ID from env', () => {
    process.env['EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID'] = '  123.apps.googleusercontent.com  ';
    expect(readGoogleWebClientId()).toBe('123.apps.googleusercontent.com');
  });

  it('warns once on Android in __DEV__ when the web client ID is empty', () => {
    Reflect.deleteProperty(process.env, 'EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID');
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'android' });

    warnIfAndroidGoogleWebClientIdMissing();
    warnIfAndroidGoogleWebClientIdMissing();

    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(warnSpy).toHaveBeenCalledWith(
      'EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID is empty: Android Google sign-in will fail',
    );
  });

  it('does not warn on iOS or when the web client ID is set', () => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'ios' });
    Reflect.deleteProperty(process.env, 'EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID');
    warnIfAndroidGoogleWebClientIdMissing();
    expect(warnSpy).not.toHaveBeenCalled();

    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'android' });
    process.env['EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID'] = '123.apps.googleusercontent.com';
    warnIfAndroidGoogleWebClientIdMissing();
    expect(warnSpy).not.toHaveBeenCalled();
  });
});
