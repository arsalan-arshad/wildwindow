import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentRef,
  type ReactElement,
  type ReactNode,
  type Ref,
} from 'react';
import {
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  type FlatListProps,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { useThemeColor } from '@/components/Themed';

/** Space kept between the focused input and the top of the keyboard. */
export const KEYBOARD_REVEAL_MARGIN = 24;

/** Android reports `keyboardDidShow` before the avoiding view finishes resizing. */
const ANDROID_REVEAL_DELAY_MS = 120;

export type KeyboardAvoidingContainerProps = {
  readonly children: ReactNode;
  readonly style?: StyleProp<ViewStyle>;
  readonly testID?: string;
};

/**
 * Lifts its children above the software keyboard on iOS and Android.
 *
 * `KeyboardAvoidingView` measures its frame relative to its parent, so any native
 * stack header above the screen has to be passed as `keyboardVerticalOffset`. The
 * offset is measured in window coordinates instead of importing header height from
 * react-navigation, so it stays correct on every stack screen and for tab screens
 * (the tab bar sits below the container, so only the overlap is padded).
 */
export function KeyboardAvoidingContainer({
  children,
  style,
  testID,
}: KeyboardAvoidingContainerProps) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const [offset, setOffset] = useState(0);
  const background = useThemeColor({}, 'background');

  const onLayout = useCallback((_event: LayoutChangeEvent) => {
    ref.current?.measureInWindow((_x, y) => {
      if (Number.isFinite(y)) {
        setOffset(Math.max(0, y));
      }
    });
  }, []);

  return (
    <View
      ref={ref}
      onLayout={onLayout}
      style={[styles.flex, { backgroundColor: background }, style]}
    >
      <KeyboardAvoidingView
        behavior="padding"
        keyboardVerticalOffset={offset}
        style={styles.flex}
        testID={testID}
      >
        {children}
      </KeyboardAvoidingView>
    </View>
  );
}

/**
 * How far to scroll (positive = down) so a focused input sits fully inside the
 * visible part of a scroll view, `margin` clear of the viewport edges. Returns 0
 * when the input is already visible or does not fit (never scroll past its top).
 */
export function scrollDeltaToReveal(
  input: { readonly top: number; readonly bottom: number },
  viewport: { readonly top: number; readonly bottom: number },
  margin: number = KEYBOARD_REVEAL_MARGIN,
): number {
  const overflowBottom = input.bottom + margin - viewport.bottom;
  if (overflowBottom > 0) {
    const room = input.top - margin - viewport.top;
    return Math.min(overflowBottom, Math.max(0, room));
  }
  const overflowTop = viewport.top - (input.top - margin);
  return overflowTop > 0 ? -overflowTop : 0;
}

type ScrollRef = {
  measureInWindow: (cb: (x: number, y: number, width: number, height: number) => void) => void;
  scrollTo?: (options: { y: number; animated?: boolean }) => void;
  scrollToOffset?: (options: { offset: number; animated?: boolean }) => void;
};

/**
 * Android edge-to-edge only. The scroll view shrinks after the keyboard shows, so
 * the native focus scroll (which runs against the old, taller viewport) can leave
 * the input covered. Re-measure once the avoiding view has settled and scroll the
 * focused input back into view.
 */
function useRevealFocusedInputOnAndroid(
  getScroll: () => ScrollRef | null,
  scrollY: { current: number },
): void {
  useEffect(() => {
    if (Platform.OS !== 'android') {
      return undefined;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    const subscription = Keyboard.addListener('keyboardDidShow', () => {
      if (timer !== undefined) {
        clearTimeout(timer);
      }
      timer = setTimeout(() => {
        const focused = TextInput.State.currentlyFocusedInput();
        const scroll = getScroll();
        if (focused === null || focused === undefined || scroll === null) {
          return;
        }
        scroll.measureInWindow((_sx, sy, _sw, sh) => {
          focused.measureInWindow((_x, y, _w, h) => {
            const delta = scrollDeltaToReveal(
              { top: y, bottom: y + h },
              { top: sy, bottom: sy + sh },
            );
            if (delta === 0 || !Number.isFinite(delta)) {
              return;
            }
            const target = Math.max(0, scrollY.current + delta);
            if (scroll.scrollTo !== undefined) {
              scroll.scrollTo({ y: target, animated: true });
            } else {
              scroll.scrollToOffset?.({ offset: target, animated: true });
            }
          });
        });
      }, ANDROID_REVEAL_DELAY_MS);
    });
    return () => {
      subscription.remove();
      if (timer !== undefined) {
        clearTimeout(timer);
      }
    };
  }, [getScroll, scrollY]);
}

function useScrollYTracker(onScroll: ScrollViewProps['onScroll']) {
  const scrollY = useRef(0);
  const handler = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      scrollY.current = event.nativeEvent.contentOffset.y;
      onScroll?.(event);
    },
    [onScroll],
  );
  return { scrollY, handler };
}

/**
 * Scrolling form body that keeps the focused input and the CTA below it visible.
 *
 * - iOS: native `automaticallyAdjustKeyboardInsets` pads the scroll content and
 *   scrolls the focused field into view (no header maths).
 * - Android (edge-to-edge): the window no longer resizes for the keyboard, so the
 *   scroll view sits inside a `KeyboardAvoidingContainer` and the focused input is
 *   re-revealed after the resize.
 *
 * Nested horizontal `ScrollView`s inside the form need
 * `keyboardShouldPersistTaps="handled"` too, or the first tap only hides the keyboard.
 */
export function KeyboardAwareScrollView({ children, style, onScroll, ...rest }: ScrollViewProps) {
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  const { scrollY, handler } = useScrollYTracker(onScroll);
  const getScroll = useCallback((): ScrollRef | null => ref.current, []);
  useRevealFocusedInputOnAndroid(getScroll, scrollY);

  const scroll = (
    <ScrollView
      ref={ref}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
      automaticallyAdjustKeyboardInsets
      scrollEventThrottle={16}
      style={[styles.flex, style]}
      {...rest}
      onScroll={handler}
    >
      {children}
    </ScrollView>
  );

  if (Platform.OS === 'android') {
    return (
      <KeyboardAvoidingContainer testID="keyboard-avoiding-scroll">
        {scroll}
      </KeyboardAvoidingContainer>
    );
  }

  return scroll;
}

export type KeyboardAwareFlatListProps<T> = Omit<FlatListProps<T>, 'ref'> & {
  readonly listRef?: Ref<FlatList<T>>;
};

/** `FlatList` counterpart of `KeyboardAwareScrollView` for forms that end in a result list. */
export function KeyboardAwareFlatList<T>({
  style,
  onScroll,
  listRef,
  ...rest
}: KeyboardAwareFlatListProps<T>): ReactElement {
  const innerRef = useRef<FlatList<T>>(null);
  const { scrollY, handler } = useScrollYTracker(onScroll);
  const getScroll = useCallback((): ScrollRef | null => {
    const list = innerRef.current;
    const node = list?.getNativeScrollRef() as ScrollRef | null | undefined;
    if (list === null || node === null || node === undefined) {
      return null;
    }
    return {
      measureInWindow: (cb) => {
        node.measureInWindow(cb);
      },
      scrollToOffset: (options) => {
        list.scrollToOffset(options);
      },
    };
  }, []);
  useRevealFocusedInputOnAndroid(getScroll, scrollY);

  const setRefs = useCallback(
    (instance: FlatList<T> | null) => {
      innerRef.current = instance;
      if (typeof listRef === 'function') {
        listRef(instance);
      } else if (listRef !== undefined && listRef !== null) {
        (listRef as { current: FlatList<T> | null }).current = instance;
      }
    },
    [listRef],
  );

  const list = (
    <FlatList<T>
      ref={setRefs}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
      automaticallyAdjustKeyboardInsets
      scrollEventThrottle={16}
      style={[styles.flex, style]}
      {...rest}
      onScroll={handler}
    />
  );

  if (Platform.OS === 'android') {
    return (
      <KeyboardAvoidingContainer testID="keyboard-avoiding-list">{list}</KeyboardAvoidingContainer>
    );
  }

  return list;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
});
