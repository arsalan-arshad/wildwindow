/// <reference types="node" />
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { DefaultTheme, ThemeProvider } from 'expo-router/build/react-navigation/native/index';
import { useHeaderConfigProps } from 'expo-router/build/react-navigation/native-stack/views/useHeaderConfigProps';

import { stackScreenOptions } from '@/lib/navigation-options';

const APP_DIR = join(__dirname, '..', 'app');

function routeFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? routeFiles(path) : [path];
  });
}

describe('stack navigation options', () => {
  it('hides the iOS back title (icon-only back button)', () => {
    expect(stackScreenOptions.headerBackButtonDisplayMode).toBe('minimal');
  });

  it('keeps the native header opaque so content sits below it on iOS 26', () => {
    expect(stackScreenOptions.headerTransparent).toBe(false);
  });
});

jest.mock('expo-glass-effect', () => ({ isLiquidGlassAvailable: () => true }));

describe('native header config with the shared options (iOS 26 Liquid Glass)', () => {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <ThemeProvider value={DefaultTheme}>{children}</ThemeProvider>
  );

  async function headerConfig() {
    const { result } = await renderHook(
      () =>
        useHeaderConfigProps({
          ...stackScreenOptions,
          route: { key: 'forecast-1', name: 'forecast' },
          headerBack: { title: 'Home', href: undefined },
          title: 'Forecast',
        } as never),
      { wrapper },
    );
    return result.current;
  }

  it('is opaque so content is laid out below the nav bar', async () => {
    const config = await headerConfig();
    expect(config.translucent).toBe(false);
    expect(config.backgroundColor).not.toBe('transparent');
  });

  it('shows the back chevron without the previous screen title', async () => {
    const config = await headerConfig();
    const minimal = config.backButtonDisplayMode === 'minimal' || config.backTitleVisible === false;
    expect(minimal).toBe(true);
  });
});

describe('route files', () => {
  const sources = routeFiles(APP_DIR)
    .filter((file) => /\.tsx?$/.test(file))
    .map((file) => ({ file, source: readFileSync(file, 'utf8') }));

  it('finds route files to audit', () => {
    expect(sources.length).toBeGreaterThan(10);
  });

  it.each(['headerBackTitle', 'headerBackButtonDisplayMode', 'headerBackVisible', 'headerLeft'])(
    'no route overrides %s (the shared stack options own the back button)',
    (key) => {
      const offenders = sources.filter(({ source }) => source.includes(key)).map((s) => s.file);
      expect(offenders).toEqual([]);
    },
  );

  it('no route makes the header transparent', () => {
    const offenders = sources
      .filter(({ source }) => /headerTransparent\s*:\s*true/.test(source))
      .map((s) => s.file);
    expect(offenders).toEqual([]);
  });

  it('the root stack applies the shared options', () => {
    const root = readFileSync(join(APP_DIR, '_layout.tsx'), 'utf8');
    expect(root).toContain('screenOptions={stackScreenOptions}');
  });
});
