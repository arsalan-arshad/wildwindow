import React from 'react';
import {
  DeviceEventEmitter,
  FlatList,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
} from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';

import { ReportBugForm } from '@/components/bug-report/ReportBugForm';
import { AreaPicker } from '@/components/area/AreaPicker';
import {
  KeyboardAvoidingContainer,
  KeyboardAwareFlatList,
  KeyboardAwareScrollView,
  scrollDeltaToReveal,
} from '@/components/KeyboardAvoiding';
import { SpeciesBrowse } from '@/components/species/SpeciesBrowse';
import { LogbookEntryForm } from '@/components/logbook/LogbookEntryForm';
import SignInScreen from '../app/sign-in';
import { createMockSpeciesApiClient } from '../testing/mock-api-client';
import { renderWithProviders } from '../testing/test-utils';

const originalOs = Platform.OS;

function setPlatform(os: 'ios' | 'android'): void {
  Object.defineProperty(Platform, 'OS', { configurable: true, get: () => os });
}

afterEach(() => {
  setPlatform(originalOs === 'android' ? 'android' : 'ios');
  jest.restoreAllMocks();
  jest.useRealTimers();
});

function showKeyboard(height: number): void {
  DeviceEventEmitter.emit('keyboardDidShow', {
    duration: 0,
    easing: 'keyboard',
    startCoordinates: { screenX: 0, screenY: 800, width: 400, height: 0 },
    endCoordinates: { screenX: 0, screenY: 800 - height, width: 400, height },
  });
}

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

describe('scrollDeltaToReveal', () => {
  const viewport = { top: 100, bottom: 500 };

  it('does nothing when the input is already visible', () => {
    expect(scrollDeltaToReveal({ top: 200, bottom: 240 }, viewport)).toBe(0);
  });

  it('scrolls down by the part of the input (plus margin) below the viewport', () => {
    expect(scrollDeltaToReveal({ top: 480, bottom: 520 }, viewport, 24)).toBe(44);
  });

  it('scrolls up when the input is above the viewport', () => {
    expect(scrollDeltaToReveal({ top: 90, bottom: 130 }, viewport, 24)).toBe(-34);
  });

  it('never scrolls the input past the top of the viewport', () => {
    const tall = { top: 120, bottom: 900 };
    expect(scrollDeltaToReveal(tall, viewport, 24)).toBe(0);
    const delta = scrollDeltaToReveal({ top: 300, bottom: 900 }, viewport, 24);
    expect(delta).toBe(300 - 24 - viewport.top);
  });
});

describe('Android focused input reveal', () => {
  function mockLayout(inputWindow: { y: number; h: number }) {
    type Measure = (cb: (x: number, y: number, w: number, h: number) => void) => void;
    const scrollTo = jest.fn();
    jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(scrollTo);
    jest.spyOn(ScrollView.prototype, 'measureInWindow').mockImplementation(((
      ...args: unknown[]
    ) => {
      (args[0] as Parameters<Measure>[0])(0, 100, 400, 400);
    }) as never);
    jest.spyOn(TextInput.State, 'currentlyFocusedInput').mockReturnValue({
      measureInWindow: (cb: (x: number, y: number, w: number, h: number) => void) => {
        cb(0, inputWindow.y, 300, inputWindow.h);
      },
    } as unknown as ReturnType<typeof TextInput.State.currentlyFocusedInput>);
    return scrollTo;
  }

  it('scrolls a covered input back into view after the keyboard shows', async () => {
    jest.useFakeTimers();
    setPlatform('android');
    const scrollTo = mockLayout({ y: 470, h: 40 });
    const view = await render(
      <KeyboardAwareScrollView testID="scroll">
        <TextInput testID="input" />
      </KeyboardAwareScrollView>,
    );
    await act(async () => {
      showKeyboard(300);
      jest.advanceTimersByTime(500);
    });
    view.unmount();
    expect(scrollTo).toHaveBeenCalledWith({ y: 34, animated: true });
  });

  it('leaves the scroll position alone when the input is already visible', async () => {
    jest.useFakeTimers();
    setPlatform('android');
    const scrollTo = mockLayout({ y: 200, h: 40 });
    const view = await render(
      <KeyboardAwareScrollView testID="scroll">
        <TextInput testID="input" />
      </KeyboardAwareScrollView>,
    );
    await act(async () => {
      showKeyboard(300);
      jest.advanceTimersByTime(500);
    });
    view.unmount();
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('does not subscribe on iOS (native insets handle it)', async () => {
    jest.useFakeTimers();
    setPlatform('ios');
    const scrollTo = mockLayout({ y: 470, h: 40 });
    const view = await render(
      <KeyboardAwareScrollView testID="scroll">
        <TextInput testID="input" />
      </KeyboardAwareScrollView>,
    );
    await act(async () => {
      showKeyboard(300);
      jest.advanceTimersByTime(500);
    });
    view.unmount();
    expect(scrollTo).not.toHaveBeenCalled();
  });
});

describe('KeyboardAwareFlatList', () => {
  it.each(['ios', 'android'] as const)('configures keyboard handling on %s', async (os) => {
    setPlatform(os);
    const view = await render(
      <KeyboardAwareFlatList
        testID="list"
        data={['a']}
        keyExtractor={(item) => item}
        renderItem={({ item }) => <Text>{item}</Text>}
      />,
    );
    const list = view.getByTestId('list');
    expect(list.props.automaticallyAdjustKeyboardInsets).toBe(true);
    expect(list.props.keyboardShouldPersistTaps).toBe('handled');
    expect(view.queryByTestId('keyboard-avoiding-list') !== null).toBe(os === 'android');
  });

  it('forwards the list ref', async () => {
    setPlatform('ios');
    const ref = React.createRef<FlatList<string>>();
    await render(
      <KeyboardAwareFlatList
        listRef={ref}
        data={['a']}
        keyExtractor={(item) => item}
        renderItem={({ item }) => <Text>{item}</Text>}
      />,
    );
    expect(ref.current).not.toBeNull();
  });
});

describe('search screens keep results tappable with the keyboard up (WPO-130)', () => {
  it.each(['ios', 'android'] as const)(
    'area picker is one scrolling list (header, results, map and CTA) on %s',
    async (os) => {
      setPlatform(os);
      const api = createMockSpeciesApiClient({ list: [], detailById: {}, seasonalityById: {} });
      const view = await renderWithProviders(<AreaPicker />, { apiClient: api });
      const list = view.getByTestId('area-list');
      expect(list.props.automaticallyAdjustKeyboardInsets).toBe(true);
      expect(list.props.keyboardShouldPersistTaps).toBe('handled');
      expect(view.getByTestId('area-search')).toBeTruthy();
      expect(view.getByTestId('area-use-my-location')).toBeTruthy();
      expect(view.getByTestId('coarse-cell-map-empty')).toBeTruthy();
      expect(view.queryByTestId('keyboard-avoiding-list') !== null).toBe(os === 'android');
    },
  );

  it('species browse list taps through the keyboard and dismisses on drag', async () => {
    setPlatform('ios');
    const api = createMockSpeciesApiClient({ list: [], detailById: {}, seasonalityById: {} });
    const view = await renderWithProviders(<SpeciesBrowse />, { apiClient: api });
    const list = await view.findByTestId('species-list');
    expect(list.props.keyboardShouldPersistTaps).toBe('handled');
    expect(list.props.keyboardDismissMode).toBe('on-drag');
  });

  it('logbook species chips accept the first tap while the notes field is focused', async () => {
    setPlatform('ios');
    const view = await renderWithProviders(<LogbookEntryForm onCreated={jest.fn()} />);
    expect(view.getByTestId('logbook-species-row').props.keyboardShouldPersistTaps).toBe('handled');
  });
});
