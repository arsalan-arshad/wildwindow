// Pure helpers for the Android Google Sign-In diagnostic (no I/O, no clock).
// Diagnoses only: a passing report does not prove sign-in works.

export const DEFAULT_PACKAGE_NAME = 'studio.arsalandev.wildwindow';
export const WEB_CLIENT_ID_ENV = 'EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID';

const GOOGLE_CLIENT_ID_SUFFIX = '.apps.googleusercontent.com';

/**
 * Strip colons/whitespace and lowercase. Returns '' when the input is not a
 * 40-hex (SHA-1) or 64-hex (SHA-256) digest after normalisation.
 * @param {unknown} value
 * @returns {string}
 */
export function normalizeFingerprint(value) {
  if (typeof value !== 'string') return '';
  const hex = value.replace(/[\s:]/g, '').replace(/^sha-?(?:1|256)[=-]?/i, '');
  if (!/^[0-9a-fA-F]+$/.test(hex)) return '';
  const lower = hex.toLowerCase();
  return lower.length === 40 || lower.length === 64 ? lower : '';
}

/**
 * @param {string} normalized output of normalizeFingerprint
 * @returns {'sha1' | 'sha256' | null}
 */
export function fingerprintKind(normalized) {
  if (/^[0-9a-f]{40}$/.test(normalized)) return 'sha1';
  if (/^[0-9a-f]{64}$/.test(normalized)) return 'sha256';
  return null;
}

/** Colon-separated uppercase form used by Firebase / keytool, e.g. `AA:BB:..`. */
export function formatFingerprint(normalized) {
  return normalized.toUpperCase().replace(/(..)(?=.)/g, '$1:');
}

/**
 * Pull every SHA-1 / SHA-256 out of free text (`eas credentials` output,
 * `keytool -list -v`, Play Console copy/paste). Other hex lengths (MD5, git
 * SHAs of other sizes) are ignored. Result is de-duplicated, order preserved.
 * @param {string} text
 * @returns {{ sha1: string[]; sha256: string[] }}
 */
export function extractFingerprints(text) {
  const pattern =
    /(?<![0-9A-Za-z])(?:[0-9A-Fa-f]{2}(?::[0-9A-Fa-f]{2})+|[0-9A-Fa-f]{40}|[0-9A-Fa-f]{64})(?![0-9A-Za-z])/g;
  /** @type {string[]} */
  const sha1 = [];
  /** @type {string[]} */
  const sha256 = [];
  for (const match of text.matchAll(pattern)) {
    const normalized = normalizeFingerprint(match[0]);
    const kind = fingerprintKind(normalized);
    if (kind === 'sha1' && !sha1.includes(normalized)) sha1.push(normalized);
    if (kind === 'sha256' && !sha256.includes(normalized)) sha256.push(normalized);
  }
  return { sha1, sha256 };
}

/**
 * Value of `KEY` in dotenv-style text (last assignment wins, quotes stripped).
 * Only the requested key is ever read.
 * @param {string} text
 * @param {string} key
 * @returns {string | undefined}
 */
export function parseEnvFileValue(text, key) {
  let found;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.startsWith('#')) continue;
    const match = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (match?.[1] !== key) continue;
    let value = (match[2] ?? '').trim();
    const quote = value[0];
    if ((quote === '"' || quote === "'") && value.lastIndexOf(quote) > 0) {
      value = value.slice(1, value.lastIndexOf(quote));
    } else {
      value = value.replace(/\s+#.*$/, '');
    }
    found = value.trim();
  }
  return found === '' ? undefined : found;
}

/**
 * Value of `KEY` in `eas env:list` output. Handles `KEY=value` (short format)
 * and the long format's `Name: KEY` / `Value: value` blocks.
 * @param {string} text
 * @param {string} key
 * @returns {string | undefined}
 */
export function parseEasEnvOutput(text, key) {
  const short = parseEnvFileValue(text, key);
  if (short !== undefined) return short;
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const name = /^\s*Name:\s*(\S+)\s*$/.exec(lines[i] ?? '');
    if (name?.[1] !== key) continue;
    for (let j = i + 1; j < Math.min(lines.length, i + 8); j += 1) {
      if (/^\s*Name:/.test(lines[j] ?? '')) break;
      const value = /^\s*Value:\s*(.+?)\s*$/.exec(lines[j] ?? '');
      if (value?.[1] !== undefined) return value[1];
    }
  }
  return undefined;
}

/** Project number is the numeric prefix of a Google client ID. */
export function projectNumberOfClientId(clientId) {
  const match = /^(\d+)-/.exec(clientId);
  return match?.[1];
}

/**
 * @typedef {{ clientType: number; clientId: string; source: string; clientIndex: number;
 *   androidPackage: string | undefined; certificateHash: string | undefined }} OAuthClient
 * @typedef {{ ok: true; projectId: string | undefined; projectNumber: string | undefined;
 *   androidApps: { packageName: string; index: number }[]; oauthClients: OAuthClient[] }
 *   | { ok: false; error: string }} ParsedGoogleServices
 */

/**
 * Extract the non-secret facts (package names, OAuth client ids, cert hashes)
 * from a parsed google-services.json. API keys are deliberately not read.
 * @param {unknown} json
 * @returns {ParsedGoogleServices}
 */
export function parseGoogleServices(json) {
  if (!isRecord(json)) return { ok: false, error: 'Top level is not a JSON object.' };
  const clients = json['client'];
  if (!Array.isArray(clients)) return { ok: false, error: 'Missing "client" array.' };
  const info = isRecord(json['project_info']) ? json['project_info'] : {};
  /** @type {OAuthClient[]} */
  const oauthClients = [];
  /** @type {{ packageName: string; index: number }[]} */
  const androidApps = [];

  clients.forEach((client, index) => {
    if (!isRecord(client)) return;
    const clientInfo = isRecord(client['client_info']) ? client['client_info'] : {};
    const androidInfo = isRecord(clientInfo['android_client_info'])
      ? clientInfo['android_client_info']
      : {};
    const appPackage = str(androidInfo['package_name']);
    if (appPackage !== undefined) androidApps.push({ packageName: appPackage, index });

    const services = isRecord(client['services']) ? client['services'] : {};
    const invite = isRecord(services['appinvite_service']) ? services['appinvite_service'] : {};
    const groups = [
      ['oauth_client', client['oauth_client']],
      ['appinvite_service.other_platform_oauth_client', invite['other_platform_oauth_client']],
    ];
    for (const [source, entries] of groups) {
      if (!Array.isArray(entries)) continue;
      for (const entry of entries) {
        if (!isRecord(entry)) continue;
        const clientType = typeof entry['client_type'] === 'number' ? entry['client_type'] : 0;
        const android = isRecord(entry['android_info']) ? entry['android_info'] : {};
        const hash = normalizeFingerprint(str(android['certificate_hash']) ?? '');
        oauthClients.push({
          clientType,
          clientId: str(entry['client_id']) ?? '',
          source: String(source),
          clientIndex: index,
          androidPackage: str(android['package_name']),
          certificateHash: hash === '' ? str(android['certificate_hash']) : hash,
        });
      }
    }
  });

  return {
    ok: true,
    projectId: str(info['project_id']),
    projectNumber: str(info['project_number']),
    androidApps,
    oauthClients,
  };
}

/**
 * @typedef {'pass' | 'fail' | 'warn' | 'skip' | 'info'} Status
 * @typedef {{ id: string; status: Status; title: string; detail?: string; next?: string }} Check
 */

/**
 * @param {{
 *   parsed: ParsedGoogleServices | null;
 *   googleServicesPath: string | undefined;
 *   googleServicesError?: string | undefined;
 *   packageName: string;
 *   webClientIds: { source: string; value: string }[];
 *   sha1: string[];
 *   sha256: string[];
 * }} input
 * @returns {Check[]}
 */
export function runChecks(input) {
  /** @type {Check[]} */
  const checks = [];
  const { parsed, packageName } = input;

  if (parsed === null || !parsed.ok) {
    checks.push({
      id: 'google-services',
      status: 'fail',
      title: 'google-services.json found and valid',
      detail:
        parsed === null
          ? (input.googleServicesError ?? 'No google-services.json located.')
          : `${input.googleServicesPath ?? 'file'}: ${parsed.error}`,
      next: 'Download google-services.json from Firebase Console -> Project settings -> Your apps -> Android and pass it as the first argument (or set GOOGLE_SERVICES_JSON).',
    });
    pushWebIdOnlyChecks(checks, input);
    pushFingerprintSkips(checks, input, 'google-services.json unavailable');
    return checks;
  }

  checks.push({
    id: 'google-services',
    status: 'pass',
    title: 'google-services.json found and valid',
    detail: `${input.googleServicesPath ?? ''} (project ${parsed.projectId ?? '?'}, number ${parsed.projectNumber ?? '?'})`,
  });

  const androidApp = parsed.androidApps.find((app) => app.packageName === packageName);
  if (androidApp === undefined) {
    const present = parsed.androidApps.map((app) => app.packageName);
    checks.push({
      id: 'package',
      status: 'fail',
      title: `Android app ${packageName} registered in google-services.json`,
      detail: `Packages in file: ${present.length > 0 ? present.join(', ') : '(none)'}`,
      next: `Add an Android app with package name ${packageName} in Firebase Console and download a fresh google-services.json.`,
    });
  } else {
    checks.push({
      id: 'package',
      status: 'pass',
      title: `Android app ${packageName} registered in google-services.json`,
    });
  }

  const androidClients = parsed.oauthClients.filter(
    (c) =>
      c.clientType === 1 &&
      c.source === 'oauth_client' &&
      (c.androidPackage === packageName ||
        (androidApp !== undefined && c.clientIndex === androidApp.index)),
  );
  const androidHashes = unique(
    androidClients.flatMap((c) =>
      c.certificateHash !== undefined && c.certificateHash !== '' ? [c.certificateHash] : [],
    ),
  );
  if (androidHashes.length === 0) {
    checks.push({
      id: 'android-clients',
      status: 'fail',
      title: 'Android OAuth clients (client_type 1) present with certificate hashes',
      detail: 'No client_type 1 entries with android_info.certificate_hash for this package.',
      next: 'In Firebase Console add the SHA-1 for the signing key and enable Google sign-in, then re-download google-services.json (an empty oauth_client array means the file predates that).',
    });
  } else {
    checks.push({
      id: 'android-clients',
      status: 'pass',
      title: 'Android OAuth clients (client_type 1) present with certificate hashes',
      detail: `${androidHashes.length} SHA-1 certificate hash(es) registered for ${packageName} (values not printed; compare in Firebase Console).`,
    });
  }

  const webClients = unique(
    parsed.oauthClients
      .filter((c) => c.clientType === 3 && c.clientId !== '')
      .map((c) => c.clientId),
  );
  if (webClients.length === 0) {
    checks.push({
      id: 'web-clients',
      status: 'fail',
      title: 'Web OAuth client (client_type 3) present',
      detail: 'No client_type 3 entry in google-services.json.',
      next: 'Enable Google under Firebase Console -> Authentication -> Sign-in method, then re-download google-services.json.',
    });
  } else {
    checks.push({
      id: 'web-clients',
      status: 'pass',
      title: 'Web OAuth client (client_type 3) present',
      detail: `${webClients.length} client_type 3 entr${webClients.length === 1 ? 'y' : 'ies'} in file (IDs not printed).`,
    });
  }

  if (input.webClientIds.length === 0) {
    checks.push(missingWebIdCheck());
  } else {
    const distinct = unique(input.webClientIds.map((c) => c.value));
    if (distinct.length > 1) {
      checks.push({
        id: 'web-id-consistent',
        status: 'fail',
        title: `${WEB_CLIENT_ID_ENV} is the same in every source`,
        detail: input.webClientIds.map((c) => `${c.source}: ${c.value}`).join('\n'),
        next: 'Make local .env and every EAS environment use the same Web client ID, then rebuild or publish an OTA update.',
      });
    }
    for (const value of distinct) {
      const sources = input.webClientIds.filter((c) => c.value === value).map((c) => c.source);
      checks.push(webIdMatchCheck(value, sources, parsed, webClients));
    }
  }

  const sha1Hashes = new Set(androidHashes);
  if (input.sha1.length === 0) {
    checks.push(missingFingerprintCheck());
  } else {
    for (const sha of input.sha1) {
      if (sha1Hashes.has(sha)) {
        checks.push({
          id: 'sha1-match',
          status: 'pass',
          title: `SHA-1 ${formatFingerprint(sha)} is in google-services.json`,
        });
      } else {
        checks.push({
          id: 'sha1-match',
          status: 'fail',
          title: `SHA-1 ${formatFingerprint(sha)} is in google-services.json`,
          detail:
            androidHashes.length > 0
              ? `Not in file: none of the ${androidHashes.length} registered hash(es) equals this SHA-1 (file values not printed).`
              : 'File has no Android certificate hashes.',
          next: 'Add this SHA-1 under Firebase Console -> Project settings -> Android app, wait a few minutes, re-download google-services.json, update the EAS GOOGLE_SERVICES_JSON file env, and create a NEW native build (OTA cannot change it). Also confirm this is the key that signed the installed build (Play App Signing key for Play installs).',
        });
      }
    }
  }
  pushSha256Info(checks, input);
  return checks;
}

/** @param {Check[]} checks @param {Parameters<typeof runChecks>[0]} input */
function pushWebIdOnlyChecks(checks, input) {
  if (input.webClientIds.length === 0) {
    checks.push(missingWebIdCheck());
    return;
  }
  for (const { source, value } of input.webClientIds) {
    checks.push({
      id: 'web-id-format',
      status: value.endsWith(GOOGLE_CLIENT_ID_SUFFIX) ? 'pass' : 'fail',
      title: `${WEB_CLIENT_ID_ENV} looks like a Google client ID (${source})`,
      detail: value,
      next: `Must end with ${GOOGLE_CLIENT_ID_SUFFIX}. Cannot compare with google-services.json until it is available.`,
    });
  }
}

/** @param {Check[]} checks @param {Parameters<typeof runChecks>[0]} input @param {string} why */
function pushFingerprintSkips(checks, input, why) {
  if (input.sha1.length === 0) checks.push(missingFingerprintCheck());
  else
    checks.push({
      id: 'sha1-match',
      status: 'skip',
      title: 'SHA-1 comparison',
      detail: why,
    });
  pushSha256Info(checks, input);
}

/** @param {Check[]} checks @param {Parameters<typeof runChecks>[0]} input */
function pushSha256Info(checks, input) {
  if (input.sha256.length === 0) return;
  checks.push({
    id: 'sha256',
    status: 'info',
    title: `SHA-256 supplied (${input.sha256.length}): cannot be verified from google-services.json`,
    detail: `${input.sha256.map(formatFingerprint).join(', ')}\ngoogle-services.json only records SHA-1 (certificate_hash). Confirm SHA-256 manually in Firebase Console -> Project settings -> Android app.`,
  });
}

function missingWebIdCheck() {
  return /** @type {Check} */ ({
    id: 'web-id',
    status: 'fail',
    title: `${WEB_CLIENT_ID_ENV} found`,
    detail:
      'Not in --web-client-id, process env, .env files or --eas-env. Without it the app throws google:missing_web_client_id on Android.',
    next: `Set ${WEB_CLIENT_ID_ENV} (Plain text) in the EAS environment and apps/mobile/.env, or pass --web-client-id <id>.`,
  });
}

function missingFingerprintCheck() {
  return /** @type {Check} */ ({
    id: 'sha1-match',
    status: 'skip',
    title: 'SHA-1 comparison',
    detail: 'No SHA-1 supplied.',
    next: 'Pass --sha1 <fingerprint> or --fingerprints-file <file> (see docs/EAS.md for where to copy the installed build signer from).',
  });
}

/**
 * @param {string} value @param {string[]} sources
 * @param {Extract<ParsedGoogleServices, { ok: true }>} parsed @param {string[]} webClients
 * @returns {Check}
 */
function webIdMatchCheck(value, sources, parsed, webClients) {
  const label = `${WEB_CLIENT_ID_ENV} matches a client_type 3 entry (${sources.join(', ')})`;
  if (webClients.includes(value)) {
    return { id: 'web-id-match', status: 'pass', title: label, detail: value };
  }
  /** @type {string[]} */
  const reasons = [`Value: ${value}`];
  if (!value.endsWith(GOOGLE_CLIENT_ID_SUFFIX)) {
    reasons.push(
      `Does not end with ${GOOGLE_CLIENT_ID_SUFFIX} (wrong value or stray whitespace/quotes?).`,
    );
  }
  // Only booleans / counts derived from the file are reported, never its raw IDs.
  const entries = parsed.oauthClients;
  if (entries.some((c) => c.clientId === value && c.clientType === 1)) {
    reasons.push('It IS in the file, but as client_type 1 (Android), not type 3 (Web).');
  } else if (entries.some((c) => c.clientId === value && c.clientType === 2)) {
    reasons.push('It IS in the file, but as client_type 2 (iOS), not type 3 (Web).');
  } else if (entries.some((c) => c.clientId === value)) {
    reasons.push('It IS in the file, but not as client_type 3 (Web).');
  }
  if (webClients.some((id) => id !== value && id.toLowerCase() === value.trim().toLowerCase())) {
    reasons.push('It differs from a client_type 3 entry only by whitespace or letter case.');
  }
  const idProject = projectNumberOfClientId(value);
  if (
    idProject !== undefined &&
    parsed.projectNumber !== undefined &&
    idProject !== parsed.projectNumber
  ) {
    reasons.push(
      `Project number ${idProject} differs from google-services.json project ${parsed.projectNumber}: the ID belongs to a different Google Cloud / Firebase project.`,
    );
  }
  reasons.push(
    `google-services.json has ${webClients.length} client_type 3 entr${webClients.length === 1 ? 'y' : 'ies'} (IDs not printed; compare in Firebase Console).`,
  );
  return {
    id: 'web-id-match',
    status: 'fail',
    title: label,
    detail: reasons.join('\n'),
    next: 'Copy the Web client ID from Firebase Console -> Authentication -> Sign-in method -> Google -> Web SDK configuration, and set it in every EAS environment + .env. If the file is stale, re-download google-services.json from the same project.',
  };
}

/** Hints printed when every check passed but sign-in still fails. */
export const ALL_PASS_HINTS = [
  'The installed build may be signed by a different key than the SHA-1 you checked (Play App Signing key vs upload key vs EAS keystore). Compare against the SHA-1 of the APK/AAB actually installed.',
  'The installed build may predate the current google-services.json: the file is baked in at native build time. Check the GOOGLE_SERVICES_JSON file env in the EAS environment the build used, then rebuild. OTA updates cannot change it.',
  'The EAS build environment (development/preview/production) may hold a different google-services.json or Web client ID than the one checked here. Run again with --eas-env <environment>.',
  'Google Cloud Console -> APIs & Services -> Credentials: confirm an Android OAuth client exists for this package + SHA-1 in the SAME project as the Web client, and was not deleted or edited.',
  'Allow 5-15 minutes for Google to propagate new fingerprints, and ensure the device Google Play services is current.',
];

/**
 * @param {Check[]} checks
 * @returns {{ failed: number; passed: number; warned: number }}
 */
export function summarize(checks) {
  return {
    failed: checks.filter((c) => c.status === 'fail').length,
    passed: checks.filter((c) => c.status === 'pass').length,
    warned: checks.filter((c) => c.status === 'warn' || c.status === 'skip').length,
  };
}

/** @param {Check[]} checks @returns {string} */
export function formatReport(checks) {
  const lines = [];
  for (const check of checks) {
    lines.push(`[${check.status.toUpperCase()}] ${check.title}`);
    if (check.detail !== undefined) {
      for (const detailLine of check.detail.split('\n')) lines.push(`       ${detailLine}`);
    }
    if (check.next !== undefined && (check.status === 'fail' || check.status === 'skip')) {
      lines.push(`       Next: ${check.next}`);
    }
  }
  const { failed, passed, warned } = summarize(checks);
  lines.push('');
  lines.push(`Result: ${failed} FAIL, ${passed} PASS, ${warned} SKIP/WARN.`);
  if (failed === 0) {
    lines.push(
      'No mismatch found in the inputs given. This does not prove sign-in will work. Remaining suspects:',
    );
    for (const hint of ALL_PASS_HINTS) lines.push(`  - ${hint}`);
  }
  return lines.join('\n');
}

/** @param {unknown} value @returns {value is Record<string, unknown>} */
function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** @param {unknown} value @returns {string | undefined} */
function str(value) {
  return typeof value === 'string' ? value : undefined;
}

/** @template T @param {T[]} values @returns {T[]} */
function unique(values) {
  return [...new Set(values)];
}
