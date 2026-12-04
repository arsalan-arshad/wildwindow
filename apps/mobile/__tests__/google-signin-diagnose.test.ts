import {
  extractFingerprints,
  formatFingerprint,
  formatReport,
  normalizeFingerprint,
  parseEasEnvOutput,
  parseEnvFileValue,
  parseGoogleServices,
  projectNumberOfClientId,
  runChecks,
  summarize,
  type Check,
} from '../scripts/google-signin-diagnose-lib.js';

const PKG = 'studio.arsalandev.wildwindow';
const SHA1_HEX = '0123456789abcdef0123456789abcdef01234567';
const SHA1_COLON = SHA1_HEX.toUpperCase().replace(/(..)(?=.)/g, '$1:');
const SHA1_OTHER = 'fedcba9876543210fedcba9876543210fedcba98';
const SHA256_HEX = 'a'.repeat(64);
const PROJECT_NUMBER = '111111111111';
const WEB_ID = `${PROJECT_NUMBER}-webwebweb.apps.googleusercontent.com`;
const ANDROID_ID = `${PROJECT_NUMBER}-androidandroid.apps.googleusercontent.com`;

function googleServices(overrides?: { oauth?: unknown[]; pkg?: string }) {
  const oauth = overrides?.oauth ?? [
    {
      client_id: ANDROID_ID,
      client_type: 1,
      android_info: { package_name: PKG, certificate_hash: SHA1_HEX },
    },
    { client_id: WEB_ID, client_type: 3 },
  ];
  return {
    project_info: { project_number: PROJECT_NUMBER, project_id: 'demo' },
    client: [
      {
        client_info: { android_client_info: { package_name: overrides?.pkg ?? PKG } },
        oauth_client: oauth,
        api_key: [{ current_key: 'SHOULD_NOT_BE_PRINTED' }],
        services: { appinvite_service: { other_platform_oauth_client: [] } },
      },
    ],
  };
}

function run(json: unknown, extra: Partial<Parameters<typeof runChecks>[0]> = {}): Check[] {
  return runChecks({
    parsed: parseGoogleServices(json),
    googleServicesPath: 'google-services.json',
    packageName: PKG,
    webClientIds: [{ source: 'test', value: WEB_ID }],
    sha1: [SHA1_HEX],
    sha256: [],
    ...extra,
  });
}

const statusOf = (checks: Check[], id: string) =>
  checks.filter((c) => c.id === id).map((c) => c.status);

describe('normalizeFingerprint', () => {
  it('lowercases and strips colons and whitespace', () => {
    expect(normalizeFingerprint(SHA1_COLON)).toBe(SHA1_HEX);
    expect(normalizeFingerprint(`  ${SHA1_COLON}\n`)).toBe(SHA1_HEX);
    expect(normalizeFingerprint(`SHA1: ${SHA1_COLON}`)).toBe(SHA1_HEX);
  });

  it('accepts SHA-256 and rejects other lengths / non-hex / non-strings', () => {
    expect(normalizeFingerprint(SHA256_HEX.toUpperCase())).toBe(SHA256_HEX);
    expect(normalizeFingerprint('aa:bb')).toBe('');
    expect(normalizeFingerprint('z'.repeat(40))).toBe('');
    expect(normalizeFingerprint(undefined)).toBe('');
  });

  it('round-trips through formatFingerprint', () => {
    expect(formatFingerprint(SHA1_HEX)).toBe(SHA1_COLON);
  });
});

describe('extractFingerprints', () => {
  it('finds SHA-1 and SHA-256 in pasted eas/keytool-like text and ignores other hex', () => {
    const sha256Colon = formatFingerprint(SHA256_HEX);
    const text = [
      'Keystore credentials',
      `MD5 Fingerprint:  ${formatFingerprint('b'.repeat(32))}`,
      `SHA1 Fingerprint: ${SHA1_COLON}`,
      `SHA256:${sha256Colon}`,
      `SHA1:${SHA1_COLON}`,
      `raw ${SHA1_OTHER}`,
    ].join('\n');
    expect(extractFingerprints(text)).toEqual({
      sha1: [SHA1_HEX, SHA1_OTHER],
      sha256: [SHA256_HEX],
    });
  });

  it('does not split a SHA-256 into a SHA-1 prefix', () => {
    const { sha1, sha256 } = extractFingerprints(formatFingerprint(SHA256_HEX));
    expect(sha1).toEqual([]);
    expect(sha256).toEqual([SHA256_HEX]);
  });
});

describe('env parsing', () => {
  const key = 'EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID';

  it('reads only the requested key from dotenv text', () => {
    const text = `# c\nOTHER=secret\nexport ${key}="abc.apps.googleusercontent.com" # note\n`;
    expect(parseEnvFileValue(text, key)).toBe('abc.apps.googleusercontent.com');
    expect(parseEnvFileValue('OTHER=1', key)).toBeUndefined();
    expect(parseEnvFileValue(`${key}=`, key)).toBeUndefined();
  });

  it('reads eas env:list short and long formats', () => {
    expect(parseEasEnvOutput(`${key}=x.apps.googleusercontent.com`, key)).toBe(
      'x.apps.googleusercontent.com',
    );
    const long = `Name: OTHER\nValue: no\n\nName: ${key}\nScope: project\nValue: y.apps.googleusercontent.com\n`;
    expect(parseEasEnvOutput(long, key)).toBe('y.apps.googleusercontent.com');
  });
});

describe('parseGoogleServices', () => {
  it('collects package, hashes (normalised) and client ids without api keys', () => {
    const parsed = parseGoogleServices(googleServices());
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.projectNumber).toBe(PROJECT_NUMBER);
    expect(parsed.androidApps).toEqual([{ packageName: PKG, index: 0 }]);
    expect(parsed.oauthClients.map((c) => [c.clientType, c.clientId])).toEqual([
      [1, ANDROID_ID],
      [3, WEB_ID],
    ]);
    expect(parsed.oauthClients[0]?.certificateHash).toBe(SHA1_HEX);
    expect(JSON.stringify(parsed)).not.toContain('SHOULD_NOT_BE_PRINTED');
  });

  it('normalises uppercase / colon certificate_hash values', () => {
    const parsed = parseGoogleServices(
      googleServices({
        oauth: [
          {
            client_id: ANDROID_ID,
            client_type: 1,
            android_info: { package_name: PKG, certificate_hash: SHA1_COLON },
          },
        ],
      }),
    );
    expect(parsed.ok && parsed.oauthClients[0]?.certificateHash).toBe(SHA1_HEX);
  });

  it('rejects non-objects and missing client arrays', () => {
    expect(parseGoogleServices(null).ok).toBe(false);
    expect(parseGoogleServices({}).ok).toBe(false);
  });
});

describe('projectNumberOfClientId', () => {
  it('returns the numeric prefix', () => {
    expect(projectNumberOfClientId(WEB_ID)).toBe(PROJECT_NUMBER);
    expect(projectNumberOfClientId('nope')).toBeUndefined();
  });
});

describe('runChecks', () => {
  it('passes everything when web id and SHA-1 match', () => {
    const checks = run(googleServices(), { sha1: [SHA1_HEX] });
    expect(summarize(checks).failed).toBe(0);
    expect(statusOf(checks, 'web-id-match')).toEqual(['pass']);
    expect(statusOf(checks, 'sha1-match')).toEqual(['pass']);
  });

  it('fails when the SHA-1 of the installed build is not in the file', () => {
    const checks = run(googleServices(), { sha1: [SHA1_OTHER] });
    expect(statusOf(checks, 'sha1-match')).toEqual(['fail']);
    expect(formatReport(checks)).toContain('Next:');
  });

  it('reports one result per supplied SHA-1', () => {
    const checks = run(googleServices(), { sha1: [SHA1_HEX, SHA1_OTHER] });
    expect(statusOf(checks, 'sha1-match')).toEqual(['pass', 'fail']);
  });

  it('skips (not fails) when no SHA-1 is supplied', () => {
    const checks = run(googleServices(), { sha1: [] });
    expect(statusOf(checks, 'sha1-match')).toEqual(['skip']);
    expect(summarize(checks).failed).toBe(0);
  });

  it('only informs about SHA-256 because google-services.json cannot verify it', () => {
    const checks = run(googleServices(), { sha256: [SHA256_HEX] });
    expect(statusOf(checks, 'sha256')).toEqual(['info']);
  });

  it('fails when the web client id is an Android (type 1) id', () => {
    const checks = run(googleServices(), {
      webClientIds: [{ source: 'env', value: ANDROID_ID }],
    });
    expect(statusOf(checks, 'web-id-match')).toEqual(['fail']);
    expect(checks.find((c) => c.id === 'web-id-match')?.detail).toContain('client_type 1');
  });

  it('fails when the web client id belongs to another project', () => {
    const checks = run(googleServices(), {
      webClientIds: [{ source: 'env', value: '999-other.apps.googleusercontent.com' }],
    });
    expect(checks.find((c) => c.id === 'web-id-match')?.detail).toContain('different');
  });

  it('fails when sources disagree on the web client id', () => {
    const checks = run(googleServices(), {
      webClientIds: [
        { source: '.env', value: WEB_ID },
        { source: 'eas', value: ANDROID_ID },
      ],
    });
    expect(statusOf(checks, 'web-id-consistent')).toEqual(['fail']);
  });

  it('fails when no web client id is available', () => {
    expect(statusOf(run(googleServices(), { webClientIds: [] }), 'web-id')).toEqual(['fail']);
  });

  it('fails for an empty oauth_client array (file downloaded before SHA/Google was set up)', () => {
    const checks = run(googleServices({ oauth: [] }));
    expect(statusOf(checks, 'android-clients')).toEqual(['fail']);
    expect(statusOf(checks, 'web-clients')).toEqual(['fail']);
    expect(statusOf(checks, 'sha1-match')).toEqual(['fail']);
  });

  it('fails when the package is not registered', () => {
    expect(statusOf(run(googleServices({ pkg: 'com.other.app' })), 'package')).toEqual(['fail']);
  });

  it('still checks id format when google-services.json is missing', () => {
    const checks = runChecks({
      parsed: null,
      googleServicesPath: undefined,
      packageName: PKG,
      webClientIds: [{ source: 'env', value: 'not-a-client-id' }],
      sha1: [SHA1_HEX],
      sha256: [],
    });
    expect(statusOf(checks, 'google-services')).toEqual(['fail']);
    expect(statusOf(checks, 'web-id-format')).toEqual(['fail']);
    expect(statusOf(checks, 'sha1-match')).toEqual(['skip']);
  });

  it('never prints api keys in the report', () => {
    expect(formatReport(run(googleServices()))).not.toContain('SHOULD_NOT_BE_PRINTED');
  });

  it('never prints OAuth client IDs or certificate hashes read from google-services.json', () => {
    const suppliedWeb = `${PROJECT_NUMBER}-typo.apps.googleusercontent.com`;
    const scenarios = [
      run(googleServices(), {
        sha1: [SHA1_OTHER],
        webClientIds: [{ source: 'env', value: suppliedWeb }],
      }),
      run(googleServices(), {
        sha1: [SHA1_OTHER],
        webClientIds: [{ source: 'env', value: ANDROID_ID }],
      }),
      run(googleServices(), {
        sha1: [],
        webClientIds: [{ source: 'env', value: WEB_ID.toUpperCase() }],
      }),
    ];
    for (const checks of scenarios) {
      const output = `${formatReport(checks)}\n${JSON.stringify(checks)}`;
      expect(output).not.toContain(SHA1_HEX);
      expect(output).not.toContain(formatFingerprint(SHA1_HEX));
      expect(output).not.toContain(WEB_ID);
      expect(output).not.toContain('webwebweb');
    }
  });

  it('reports counts and a PASS for matches without echoing the file values', () => {
    const checks = run(googleServices());
    expect(checks.find((c) => c.id === 'android-clients')?.detail).toContain('1 SHA-1');
    expect(checks.find((c) => c.id === 'web-clients')?.detail).toContain('1 client_type 3 entry');
  });

  it('hints at case / whitespace differences without printing the file value', () => {
    const checks = run(googleServices(), {
      webClientIds: [{ source: 'env', value: WEB_ID.toUpperCase() }],
    });
    expect(checks.find((c) => c.id === 'web-id-match')?.detail).toContain(
      'whitespace or letter case',
    );
  });
});
