import type { ComponentProps } from 'react';
import type { Stack } from 'expo-router';

type StackScreenOptions = NonNullable<ComponentProps<typeof Stack>['screenOptions']>;

/**
 * Shared native-stack options for every pushed screen.
 *
 * - `headerBackButtonDisplayMode: 'minimal'`: iOS otherwise shows the previous
 *   screen's title next to the chevron. Never override this per screen.
 * - `headerTransparent: false`: on iOS 26 (Liquid Glass) the header is
 *   translucent unless this is explicit, so scene content starts under the nav
 *   bar. An opaque header makes UIKit lay the scene out below it, so screens need
 *   no manual top padding. Android and older iOS already behave this way.
 */
export const stackScreenOptions = {
  headerBackButtonDisplayMode: 'minimal',
  headerTransparent: false,
} as const satisfies Extract<StackScreenOptions, object>;
