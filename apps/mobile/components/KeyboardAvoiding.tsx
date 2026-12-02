import { useCallback, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  View,
  StyleSheet,
  type LayoutChangeEvent,
  type ScrollViewProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { useThemeColor } from '@/components/Themed';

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
 * react-navigation, so it stays correct on every stack screen.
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
 * Scrolling form body that keeps the focused input and the CTA below it visible.
 *
 * - iOS: native `automaticallyAdjustKeyboardInsets` pads the scroll content and
 *   scrolls the focused field into view (no header maths).
 * - Android (edge-to-edge): the window no longer resizes for the keyboard, so the
 *   scroll view sits inside a `KeyboardAvoidingContainer`.
 */
export function KeyboardAwareScrollView({ children, style, ...rest }: ScrollViewProps) {
  const scroll = (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
      automaticallyAdjustKeyboardInsets
      style={[styles.flex, style]}
      {...rest}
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

const styles = StyleSheet.create({
  flex: { flex: 1 },
});
