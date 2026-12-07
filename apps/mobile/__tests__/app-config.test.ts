/**
 * `eas init` / `eas build` shell out to `expo config --json`. A package listed
 * under `plugins` must export an Expo config plugin (`app.plugin.js`).
 * `expo-image-manipulator` is a runtime dependency only (logbook EXIF strip);
 * listing it makes config evaluation fail with PluginError / exit 1.
 *
 * Jest cwd for this package is `apps/mobile` (package.json `test` script).
 */
describe('app.config (eas init / expo config)', () => {
  it('does not list expo-image-manipulator in the plugins array', () => {
    const fs = jest.requireActual('fs') as {
      readFileSync: (filePath: string, encoding: string) => string;
    };
    const path = jest.requireActual('path') as {
      join: (...parts: string[]) => string;
    };
    const src = fs.readFileSync(path.join(process.cwd(), 'app.config.ts'), 'utf8');
    const pluginsBlock = src.match(/plugins:\s*\[([\s\S]*?)\],\s*experiments/);
    expect(pluginsBlock?.[1]).toBeDefined();
    expect(pluginsBlock?.[1]).not.toMatch(/['"]expo-image-manipulator['"]/);
  });

  it('expo config --json succeeds without EXPO_PUBLIC_* secrets and wires EAS + googleServicesFile', () => {
    const { execFileSync } = jest.requireActual('child_process') as {
      execFileSync: (file: string, args: string[], options: Record<string, unknown>) => string;
    };
    const path = jest.requireActual('path') as {
      join: (...parts: string[]) => string;
    };
    const { createRequire } = jest.requireActual('module') as {
      createRequire: (filename: string) => { resolve: (id: string) => string };
    };

    const mobileRoot = process.cwd();
    const requireFromMobile = createRequire(path.join(mobileRoot, 'package.json'));
    const env: Record<string, string | undefined> = { ...process.env };
    for (const key of Object.keys(env)) {
      if (
        key.startsWith('EXPO_PUBLIC_') ||
        key === 'GOOGLE_SERVICES_JSON' ||
        key === 'GOOGLE_SERVICES_PLIST'
      ) {
        delete env[key];
      }
    }

    const stdout = execFileSync(
      process.execPath,
      [requireFromMobile.resolve('expo/bin/cli'), 'config', '--json'],
      {
        cwd: mobileRoot,
        env,
        encoding: 'utf8',
        maxBuffer: 4 * 1024 * 1024,
      },
    );

    const parsed = JSON.parse(stdout) as {
      name: string;
      slug: string;
      owner?: string;
      ios?: { bundleIdentifier?: string; googleServicesFile?: string; usesAppleSignIn?: boolean };
      plugins?: (string | [string, ...unknown[]])[];
      android?: {
        package?: string;
        googleServicesFile?: string;
        adaptiveIcon?: { backgroundColor?: string };
      };
      updates?: { url?: string };
      runtimeVersion?: string | { policy?: string };
      extra?: { eas?: { projectId?: string } };
    };
    expect(parsed.name).toBe('WildWindow');
    expect(parsed.slug).toBe('wildwindow');
    expect(parsed.owner).toBe('arsalandev');
    expect(parsed.ios?.bundleIdentifier).toBe('studio.arsalandev.wildwindow');
    expect(parsed.android?.package).toBe('studio.arsalandev.wildwindow');
    expect(parsed.ios?.usesAppleSignIn).toBe(true);
    const pluginNames = (parsed.plugins ?? []).map((p) => (typeof p === 'string' ? p : p[0]));
    expect(pluginNames).toEqual(
      expect.arrayContaining([
        'expo-apple-authentication',
        '@react-native-google-signin/google-signin',
        'react-native-maps',
      ]),
    );
    const mapsPlugin = (parsed.plugins ?? []).find(
      (plugin) => (typeof plugin === 'string' ? plugin : plugin[0]) === 'react-native-maps',
    );
    expect(Array.isArray(mapsPlugin) ? mapsPlugin[1] : undefined).toEqual({
      androidGoogleMapsApiKey: '',
    });
    expect(parsed.ios?.googleServicesFile).toBe('./GoogleService-Info.plist');
    expect(parsed.android?.googleServicesFile).toBe('./google-services.json');
    expect(parsed.extra?.eas?.projectId).toBe('36e6ca10-4761-4338-b057-bee2208b142b');
    expect(parsed.updates?.url).toBe('https://u.expo.dev/36e6ca10-4761-4338-b057-bee2208b142b');
    expect(parsed.runtimeVersion).toEqual({ policy: 'appVersion' });
    // Light-forward brand canvas (cream-mist); must not regress to forest splash.
    expect(parsed.android?.adaptiveIcon?.backgroundColor?.toUpperCase()).toBe('#F4F7F5');
  }, 30_000);

  it('wires Expo icon/splash/adaptive/favicon paths to brand PNGs under assets/images', () => {
    const fs = jest.requireActual('fs') as {
      existsSync: (filePath: string) => boolean;
      readFileSync: (filePath: string) => Uint8Array;
    };
    const path = jest.requireActual('path') as {
      join: (...parts: string[]) => string;
      resolve: (...parts: string[]) => string;
    };
    const { createHash } = jest.requireActual('crypto') as {
      createHash: (algo: string) => {
        update: (b: Uint8Array) => { digest: (enc: string) => string };
      };
    };

    const mobileRoot = process.cwd();
    const repoRoot = path.resolve(mobileRoot, '../..');
    const local = {
      icon: path.join(mobileRoot, 'assets/images/icon.png'),
      splash: path.join(mobileRoot, 'assets/images/splash-icon.png'),
      adaptiveFg: path.join(mobileRoot, 'assets/images/android-icon-foreground.png'),
      favicon: path.join(mobileRoot, 'assets/images/favicon.png'),
    };
    for (const filePath of Object.values(local)) {
      expect(fs.existsSync(filePath)).toBe(true);
    }

    const sha = (p: string) => createHash('sha256').update(fs.readFileSync(p)).digest('hex');
    expect(sha(local.icon)).toBe(sha(path.join(repoRoot, 'assets/icons/icon-1024.png')));
    expect(sha(local.splash)).toBe(sha(path.join(repoRoot, 'assets/icons/splash-icon.png')));
    expect(sha(local.adaptiveFg)).toBe(sha(path.join(repoRoot, 'assets/icons/adaptive-icon.png')));
    expect(sha(local.favicon)).toBe(sha(path.join(repoRoot, 'assets/favicon/favicon-32.png')));
  });

  it('defaults package scripts to Expo Go (--go), with an optional dev-client script', () => {
    const fs = jest.requireActual('fs') as {
      readFileSync: (filePath: string, encoding: string) => string;
    };
    const path = jest.requireActual('path') as {
      join: (...parts: string[]) => string;
    };
    const pkg = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'package.json'), 'utf8')) as {
      scripts?: Record<string, string>;
      dependencies?: Record<string, string>;
    };
    expect(pkg.scripts?.['start']).toBe('expo start --go');
    expect(pkg.scripts?.['android']).toBe('expo start --go --android');
    expect(pkg.scripts?.['ios']).toBe('expo start --go --ios');
    expect(pkg.scripts?.['start:dev-client']).toBe('expo start --dev-client');
    // Kept for EAS developmentClient builds; must not be the default start path.
    expect(pkg.dependencies?.['expo-dev-client']).toBeDefined();
    // Expo Go / SDK 58 ships AsyncStorage 2.x — 3.x throws Native module is null.
    expect(pkg.dependencies?.['@react-native-async-storage/async-storage']).toMatch(/^[\^~]?2\./);
  });

  it('ships eas.json with development, preview, and production profiles', () => {
    const fs = jest.requireActual('fs') as {
      readFileSync: (filePath: string, encoding: string) => string;
      existsSync: (filePath: string) => boolean;
    };
    const path = jest.requireActual('path') as {
      join: (...parts: string[]) => string;
    };
    const raw = fs.readFileSync(path.join(process.cwd(), 'eas.json'), 'utf8');
    const eas = JSON.parse(raw) as {
      build?: Record<string, { channel?: string; developmentClient?: boolean }>;
    };
    expect(eas.build?.['development']?.developmentClient).toBe(true);
    expect(eas.build?.['development']?.channel).toBe('development');
    expect(eas.build?.['preview']?.channel).toBe('preview');
    expect(eas.build?.['production']?.channel).toBe('production');

    const workflows = path.join(process.cwd(), '.eas', 'workflows');
    for (const name of [
      'create-development-builds.yml',
      'build-preview.yml',
      'deploy-to-production.yml',
      'publish-preview-update.yml',
      'publish-production-update.yml',
    ]) {
      expect(fs.existsSync(path.join(workflows, name))).toBe(true);
    }
  });

  it('keeps google-services example placeholders without real project secrets', () => {
    const fs = jest.requireActual('fs') as {
      readFileSync: (filePath: string, encoding: string) => string;
      existsSync: (filePath: string) => boolean;
    };
    const path = jest.requireActual('path') as {
      join: (...parts: string[]) => string;
    };
    const root = process.cwd();
    expect(fs.existsSync(path.join(root, 'google-services.json.example'))).toBe(true);
    expect(fs.existsSync(path.join(root, 'GoogleService-Info.plist.example'))).toBe(true);
    // Real downloads must stay untracked / absent in CI.
    expect(fs.existsSync(path.join(root, 'google-services.json'))).toBe(false);
    expect(fs.existsSync(path.join(root, 'GoogleService-Info.plist'))).toBe(false);

    const androidExample = fs.readFileSync(path.join(root, 'google-services.json.example'), 'utf8');
    expect(androidExample).toContain('studio.arsalandev.wildwindow');
    expect(androidExample).toContain('REPLACE_WITH_ANDROID_API_KEY_FROM_FIREBASE_CONSOLE');

    const iosExample = fs.readFileSync(path.join(root, 'GoogleService-Info.plist.example'), 'utf8');
    expect(iosExample).toContain('studio.arsalandev.wildwindow');
    expect(iosExample).toContain('REPLACE_WITH_IOS_API_KEY_FROM_FIREBASE_CONSOLE');
  });

  it('gitignore rules cover google-services downloads and GoogleService-Info*.plist variants', () => {
    const { execFileSync } = jest.requireActual('child_process') as {
      execFileSync: (file: string, args: string[], options: Record<string, unknown>) => string;
    };
    const path = jest.requireActual('path') as {
      join: (...parts: string[]) => string;
      resolve: (...parts: string[]) => string;
    };
    const fs = jest.requireActual('fs') as {
      writeFileSync: (filePath: string, data: string) => void;
      unlinkSync: (filePath: string) => void;
    };

    const mobileRoot = process.cwd();
    const repoRoot = path.resolve(mobileRoot, '../..');
    const androidPath = path.join(mobileRoot, 'google-services.json');
    const iosPath = path.join(mobileRoot, 'GoogleService-Info.plist');
    const variantPath = path.join(mobileRoot, 'GoogleService-Info-Dev.plist');
    const examplePath = path.join(mobileRoot, 'google-services.json.example');

    fs.writeFileSync(androidPath, '{"_probe":true}\n');
    fs.writeFileSync(iosPath, '<!-- probe -->\n');
    fs.writeFileSync(variantPath, '<!-- probe-dev -->\n');
    try {
      const ignored = execFileSync(
        'git',
        [
          'check-ignore',
          '-v',
          'apps/mobile/google-services.json',
          'apps/mobile/GoogleService-Info.plist',
          'apps/mobile/GoogleService-Info-Dev.plist',
        ],
        { cwd: repoRoot, encoding: 'utf8' },
      );
      expect(ignored).toMatch(/google-services\.json/);
      expect(ignored).toMatch(/GoogleService-Info\.plist/);
      expect(ignored).toMatch(/GoogleService-Info-Dev\.plist/);

      // Examples must remain visible to git (not ignored).
      let exampleIgnored = false;
      try {
        execFileSync('git', ['check-ignore', '-v', 'apps/mobile/google-services.json.example'], {
          cwd: repoRoot,
          encoding: 'utf8',
        });
        exampleIgnored = true;
      } catch {
        exampleIgnored = false;
      }
      expect(exampleIgnored).toBe(false);
      // Silence unused-path lint in strict mode when rewrite lands differently.
      expect(androidPath.length + iosPath.length + examplePath.length).toBeGreaterThan(0);
    } finally {
      for (const p of [androidPath, iosPath, variantPath]) {
        try {
          fs.unlinkSync(p);
        } catch {
          // absent
        }
      }
    }
  });

  it('wires store-ready eas.json: environments, live https API, TestFlight/Play-draft submit', () => {
    const fs = jest.requireActual('fs') as {
      readFileSync: (filePath: string, encoding: string) => string;
    };
    const path = jest.requireActual('path') as {
      join: (...parts: string[]) => string;
    };
    type Profile = {
      extends?: string;
      environment?: string;
      env?: Record<string, string>;
      android?: { buildType?: string };
    };
    const eas = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'eas.json'), 'utf8')) as {
      build: Record<string, Profile>;
      submit: {
        production: {
          ios?: { ascAppId?: string };
          android?: {
            applicationId?: string;
            track?: string;
            releaseStatus?: string;
          };
        };
      };
    };
    for (const name of ['development', 'preview', 'production']) {
      expect(eas.build[name]?.extends).toBe('base');
      expect(eas.build[name]?.environment).toBe(name);
    }
    for (const name of ['preview', 'production']) {
      expect(eas.build[name]?.env?.['EXPO_PUBLIC_API_URL']).toMatch(/^https:\/\//);
      expect(eas.build[name]?.env?.['EXPO_PUBLIC_SITE_URL']).toMatch(/^https:\/\//);
    }
    expect(eas.build['production']?.android?.buildType).toBe('app-bundle');
    expect(eas.submit.production.ios?.ascAppId).toMatch(/^\d+$/);
    expect(eas.submit.production.ios?.ascAppId).toBe('6841809253');
    expect(eas.submit.production.android?.applicationId).toBe(
      'studio.arsalandev.wildwindow',
    );
    expect(eas.submit.production.android?.track).toBe('internal');
    expect(eas.submit.production.android?.releaseStatus).toBe('draft');

    const pkg = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'package.json'), 'utf8')) as {
      scripts?: Record<string, string>;
    };
    expect(pkg.scripts?.['eas-build-post-install']).toContain(
      "turbo run build --filter='mobile^...'",
    );
  });

  describe('store build config', () => {
    const run = (extraEnv: Record<string, string>) => {
      const { execFileSync } = jest.requireActual('child_process') as {
        execFileSync: (file: string, args: string[], options: Record<string, unknown>) => string;
      };
      const path = jest.requireActual('path') as { join: (...parts: string[]) => string };
      const { createRequire } = jest.requireActual('module') as {
        createRequire: (filename: string) => { resolve: (id: string) => string };
      };
      const mobileRoot = process.cwd();
      const requireFromMobile = createRequire(path.join(mobileRoot, 'package.json'));
      const env: Record<string, string | undefined> = { ...process.env };
      for (const key of Object.keys(env)) {
        if (key.startsWith('EXPO_PUBLIC_') || key.startsWith('EAS_BUILD')) {
          delete env[key];
        }
      }
      return execFileSync(
        process.execPath,
        [requireFromMobile.resolve('expo/bin/cli'), 'config', '--json'],
        {
          cwd: mobileRoot,
          env: { ...env, ...extraEnv },
          encoding: 'utf8',
          stdio: ['ignore', 'pipe', 'pipe'],
          maxBuffer: 4 * 1024 * 1024,
        },
      );
    };

    it('sets versioning, export compliance and a minimal Android permission list', () => {
      const parsed = JSON.parse(run({})) as {
        version: string;
        ios?: { infoPlist?: Record<string, unknown> };
        android?: { permissions?: string[]; blockedPermissions?: string[] };
        extra?: { apiUrl?: string };
      };
      expect(parsed.version).toMatch(/^\d+\.\d+\.\d+$/);
      expect(parsed.version).not.toBe('0.0.0');
      expect(parsed.ios?.infoPlist?.['ITSAppUsesNonExemptEncryption']).toBe(false);
      expect(parsed.android?.blockedPermissions).toEqual(
        expect.arrayContaining(['android.permission.RECORD_AUDIO', 'android.permission.CAMERA']),
      );
      expect(parsed.extra?.apiUrl).toBe('http://localhost:3001');
    });

    it('fails a production EAS build without an https EXPO_PUBLIC_API_URL', () => {
      expect(() => run({ EAS_BUILD_PROFILE: 'production' })).toThrow();
      expect(() =>
        run({ EAS_BUILD_PROFILE: 'production', EXPO_PUBLIC_API_URL: 'http://localhost:3001' }),
      ).toThrow();
    });

    it('accepts a production EAS build with the live https API URL', () => {
      const parsed = JSON.parse(
        run({
          EAS_BUILD_PROFILE: 'production',
          EXPO_PUBLIC_API_URL: 'https://api.example.test',
        }),
      ) as { extra?: { apiUrl?: string } };
      expect(parsed.extra?.apiUrl).toBe('https://api.example.test');
    });

    it('passes EXPO_PUBLIC_GOOGLE_MAPS_API_KEY to the react-native-maps plugin only', () => {
      const parsed = JSON.parse(
        run({
          EXPO_PUBLIC_GOOGLE_MAPS_API_KEY: '  maps-key-for-test  ',
        }),
      ) as {
        plugins?: (string | [string, Record<string, unknown>?])[];
        extra?: Record<string, unknown>;
        android?: { config?: { googleMaps?: { apiKey?: string } } };
      };
      const mapsPlugin = (parsed.plugins ?? []).find(
        (plugin) => (typeof plugin === 'string' ? plugin : plugin[0]) === 'react-native-maps',
      );
      expect(mapsPlugin).toEqual([
        'react-native-maps',
        { androidGoogleMapsApiKey: 'maps-key-for-test' },
      ]);
      // expo-maps field stays unset; iOS must not switch to Google Maps.
      expect(parsed.android?.config?.googleMaps?.apiKey).toBeUndefined();
      expect(parsed.extra?.['googleMapsApiKey']).toBeUndefined();
    });
  });
});
