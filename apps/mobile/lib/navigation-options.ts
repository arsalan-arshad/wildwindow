import type { ComponentProps } from 'react';
import type { Stack } from 'expo-router';

type StackScreenOptions = NonNullable<ComponentProps<typeof Stack>['screenOptions']>;

/**
 * iOS shows the previous screen's title next to the back chevron by default
 * (for example "(tabs)" or a route name). Keep the chevron only.
 */
export const stackScreenOptions = {
  headerBackButtonDisplayMode: 'minimal',
} as const satisfies Extract<StackScreenOptions, object>;
