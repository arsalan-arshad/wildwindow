import React from 'react';
import { DeviceEventEmitter, Platform, StyleSheet, Text, TextInput } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';

import { ReportBugForm } from '@/components/bug-report/ReportBugForm';
import { KeyboardAvoidingContainer, KeyboardAwareScrollView } from '@/components/KeyboardAvoiding';
import { LogbookEntryForm } from '@/components/logbook/LogbookEntryForm';
import SignInScreen from '../app/sign-in';
import { renderWithProviders } from '../testing/test-utils';

const originalOs = Platform.OS;

function setPlatform(os: 'ios' | 'android'): void {
  Object.defineProperty(Platform, 'OS', { configurable: true, get: () => os });
}

afterEach(() => {
  setPlatform(originalOs === 'android' ? 'android' : 'ios');
});

function bottomPadding(style: unknown): number {
  const flat = StyleSheet.flatten(style as Parameters<typeof StyleSheet.flatten>[0]);
  const bottom = (flat as { paddingBottom?: number } | undefined)?.paddingBottom;
  return typeof bottom === 'number' ? bottom : 0;
}

describe('KeyboardAvoidingContainer', () => {
  it('pads its content by the part of the keyboard that overlaps it', async () => {
    setPlatform('android');
    const view = await render(
      <KeyboardAvoidingContainer testID="kav">
        <Text>child</Text>
      </KeyboardAvoidingContainer>,
    );
    const container = view.getByTestId('kav');
    await act(async () => {
      fireEvent(container, 'layout', {
        nativeEvent: { layout: { x: 0, y: 0, width: 400, height: 800 } },
        persist: () => undefined,
      });
    });
    await act(async () => {
      DeviceEventEmitter.emit('keyboardDidShow', {
        duration: 0,
        easing: 'keyboard',
        startCoordinates: { screenX: 0, screenY: 800, width: 400, height: 0 },
        endCoordinates: { screenX: 0, screenY: 500, width: 400, height: 300 },
      });
    });
    expect(bottomPadding(view.getByTestId('kav').props.style)).toBe(300);
    expect(view.getByText('child')).toBeTruthy();
  });
});

describe('KeyboardAwareScrollView', () => {
  it('adjusts insets natively on iOS without an extra avoiding view', async () => {
    setPlatform('ios');
    const view = await render(
      <KeyboardAwareScrollView testID="scroll">
        <TextInput testID="input" />
      </KeyboardAwareScrollView>,
    );
    const scroll = view.getByTestId('scroll');
    expect(scroll.props.automaticallyAdjustKeyboardInsets).toBe(true);
    expect(scroll.props.keyboardShouldPersistTaps).toBe('handled');
    expect(scroll.props.keyboardDismissMode).toBe('interactive');
    expect(view.queryByTestId('keyboard-avoiding-scroll')).toBeNull();
  });

  it('wraps the scroll view in a keyboard avoiding view on Android', async () => {
    setPlatform('android');
    const view = await render(
      <KeyboardAwareScrollView testID="scroll">
        <TextInput testID="input" />
      </KeyboardAwareScrollView>,
    );
    expect(view.getByTestId('keyboard-avoiding-scroll')).toBeTruthy();
    const scroll = view.getByTestId('scroll');
    expect(scroll.props.keyboardShouldPersistTaps).toBe('handled');
    expect(scroll.props.keyboardDismissMode).toBe('on-drag');
  });
});

describe('forms with text inputs keep inputs and CTAs reachable (WPO-127)', () => {
  it.each(['ios', 'android'] as const)('sign-in screen on %s', async (os) => {
    setPlatform(os);
    const view = await renderWithProviders(<SignInScreen />);
    const scroll = view.getByTestId('sign-in-scroll');
    expect(scroll.props.automaticallyAdjustKeyboardInsets).toBe(true);
    expect(scroll.props.keyboardShouldPersistTaps).toBe('handled');
    expect(view.getByTestId('sign-in-email')).toBeTruthy();
    expect(view.getByTestId('sign-in-submit')).toBeTruthy();
    expect(view.queryByTestId('keyboard-avoiding-scroll') !== null).toBe(os === 'android');
  });

  it.each(['ios', 'android'] as const)('report bug form on %s', async (os) => {
    setPlatform(os);
    const view = await renderWithProviders(<ReportBugForm testID="report-bug-form" />);
    const scroll = view.getByTestId('report-bug-form');
    expect(scroll.props.automaticallyAdjustKeyboardInsets).toBe(true);
    expect(scroll.props.keyboardShouldPersistTaps).toBe('handled');
    expect(view.getByTestId('report-bug-submit')).toBeTruthy();
    expect(view.queryByTestId('keyboard-avoiding-scroll') !== null).toBe(os === 'android');
  });

  it('logbook entry form on Android is wrapped for the keyboard', async () => {
    setPlatform('android');
    const view = await renderWithProviders(<LogbookEntryForm onCreated={jest.fn()} />);
    expect(view.getByTestId('keyboard-avoiding-scroll')).toBeTruthy();
    expect(view.getByTestId('logbook-notes')).toBeTruthy();
  });
});
