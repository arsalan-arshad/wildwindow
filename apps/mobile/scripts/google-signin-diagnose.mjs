#!/usr/bin/env node
// Diagnose Android Google Sign-In config mismatches (google:10 / DEVELOPER_ERROR,
// AuthClientError provider_not_configured). Read-only; DOES NOT fix anything.
// Zero dependencies: run with plain `node` (Node 22).
//
//   pnpm --filter mobile diagnose:google-signin -- [google-services.json] [options]
//
// Prints only public values (client IDs, certificate hashes, package names).
// Only EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID is read from env / .env / EAS output.

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_PACKAGE_NAME,
  WEB_CLIENT_ID_ENV,
  extractFingerprints,
  formatReport,
  normalizeFingerprint,
  parseEasEnvOutput,
  parseEnvFileValue,
  parseGoogleServices,
  runChecks,
  summarize,
} from './google-signin-diagnose-lib.js';

const USAGE = `Usage: node scripts/google-signin-diagnose.mjs [google-services.json] [options]

google-services.json  Path (or --google-services <path>). Default search: $GOOGLE_SERVICES_JSON,
                      ./google-services.json, apps/mobile/google-services.json, repo root.

Options:
  --web-client-id <id>        Web client ID to check (else $${WEB_CLIENT_ID_ENV}, .env files)
  --eas-env <name>            Also read ${WEB_CLIENT_ID_ENV} from \`eas env:list <name>\` (repeatable;
                              needs eas-cli logged in; best effort)
  --eas-env-file <file>       Saved \`eas env:list --format short\` output ('-' = stdin)
  --sha1 <fp[,fp]>            SHA-1 of the signing key of the INSTALLED build (colons optional; repeatable)
  --sha256 <fp[,fp]>          SHA-256 (informational: google-services.json does not contain it)
  --fingerprints-file <file>  Text containing fingerprints (eas credentials / keytool / Play Console
                              paste; '-' = stdin). SHA-1 and SHA-256 are auto-detected.
  --package <name>            Android package (default ${DEFAULT_PACKAGE_NAME})
  --json                      Machine-readable output
  -h, --help

Exit codes: 0 no failures, 1 at least one FAIL, 2 usage error.`;

const scriptDir = dirname(fileURLToPath(import.meta.url));
const mobileDir = resolve(scriptDir, '..');
const repoRoot = resolve(mobileDir, '..', '..');

/** @param {string[]} argv */
function parseArgs(argv) {
  /** @type {{ positional: string[]; web: string | undefined; easEnv: string[]; easEnvFile: string[]; sha1: string[]; sha256: string[]; fpFiles: string[]; googleServices: string | undefined; pkg: string | undefined; json: boolean; help: boolean }} */
  const out = {
    positional: [],
    web: undefined,
    easEnv: [],
    easEnvFile: [],
    sha1: [],
    sha256: [],
    fpFiles: [],
    googleServices: undefined,
    pkg: undefined,
    json: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i] ?? '';
    const eq = arg.startsWith('--') ? arg.indexOf('=') : -1;
    const flag = eq > 0 ? arg.slice(0, eq) : arg;
    const take = () => {
      if (eq > 0) return arg.slice(eq + 1);
      i += 1;
      const value = argv[i];
      if (value === undefined) throw new Error(`${flag} needs a value`);
      return value;
    };
    switch (flag) {
      case '-h':
      case '--help':
        out.help = true;
        break;
      case '--json':
        out.json = true;
        break;
      case '--web-client-id':
        out.web = take().trim();
        break;
      case '--eas-env':
        out.easEnv.push(take());
        break;
      case '--eas-env-file':
        out.easEnvFile.push(take());
        break;
      case '--sha1':
        out.sha1.push(...take().split(','));
        break;
      case '--sha256':
        out.sha256.push(...take().split(','));
        break;
      case '--fingerprints-file':
        out.fpFiles.push(take());
        break;
      case '--google-services':
        out.googleServices = take();
        break;
      case '--package':
        out.pkg = take();
        break;
      default:
        if (arg.startsWith('-') && arg !== '-') throw new Error(`Unknown option ${arg}`);
        out.positional.push(arg);
    }
  }
  return out;
}

/** @param {string} path */
function readTextOrStdin(path) {
  return readFileSync(path === '-' ? 0 : path, 'utf8');
}

function locateGoogleServices(explicit) {
  if (explicit !== undefined) return existsSync(explicit) ? resolve(explicit) : undefined;
  const candidates = [
    process.env['GOOGLE_SERVICES_JSON'],
    resolve(process.cwd(), 'google-services.json'),
    resolve(mobileDir, 'google-services.json'),
    resolve(repoRoot, 'google-services.json'),
  ];
  return candidates.find((p) => p !== undefined && p !== '' && existsSync(p));
}

function collectWebClientIds(args) {
  /** @type {{ source: string; value: string }[]} */
  const found = [];
  const add = (source, value) => {
    if (typeof value === 'string' && value.trim() !== '')
      found.push({ source, value: value.trim() });
  };
  add('--web-client-id', args.web);
  add('process env', process.env[WEB_CLIENT_ID_ENV]);

  const seen = new Set();
  const names = ['.env.local', '.env', '.env.production', '.env.preview', '.env.development'];
  for (const dir of [process.cwd(), mobileDir, repoRoot]) {
    for (const name of names) {
      const file = resolve(dir, name);
      if (seen.has(file) || !existsSync(file)) continue;
      seen.add(file);
      add(file, parseEnvFileValue(readFileSync(file, 'utf8'), WEB_CLIENT_ID_ENV));
    }
  }

  for (const file of args.easEnvFile) {
    add(`eas env file ${file}`, parseEasEnvOutput(readTextOrStdin(file), WEB_CLIENT_ID_ENV));
  }
  const notes = [];
  for (const envName of args.easEnv) {
    const output = runEasEnvList(envName);
    if (output.error !== undefined) {
      notes.push(`eas env:list ${envName}: ${output.error}`);
      continue;
    }
    const value = parseEasEnvOutput(output.text, WEB_CLIENT_ID_ENV);
    if (value === undefined)
      notes.push(
        `eas env:list ${envName}: ${WEB_CLIENT_ID_ENV} not found (unset, or masked as secret).`,
      );
    add(`eas env:${envName}`, value);
  }
  return { found, notes };
}

/** @param {string} envName */
function runEasEnvList(envName) {
  const attempts = [
    ['eas', ['env:list', envName, '--format', 'short']],
    ['npx', ['--yes', 'eas-cli', 'env:list', envName, '--format', 'short']],
  ];
  let lastError = 'eas-cli not available';
  for (const [cmd, cmdArgs] of attempts) {
    const result = spawnSync(cmd, cmdArgs, { cwd: mobileDir, encoding: 'utf8', timeout: 120_000 });
    if (result.error !== undefined) {
      lastError = result.error.message;
      continue;
    }
    if (result.status === 0) return { text: result.stdout, error: undefined };
    const lines = `${result.stderr}\n${result.stdout}`
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line !== '' && !line.startsWith('npm warn'));
    lastError = lines[0] ?? `exit ${String(result.status)}`;
  }
  return { text: '', error: lastError };
}

function packageFromAppConfig() {
  const file = resolve(mobileDir, 'app.config.ts');
  if (!existsSync(file)) return undefined;
  return /^\s*package:\s*['"]([^'"]+)['"]/m.exec(readFileSync(file, 'utf8'))?.[1];
}

function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(`${error instanceof Error ? error.message : String(error)}\n\n${USAGE}`);
    return 2;
  }
  if (args.help) {
    console.log(USAGE);
    return 0;
  }

  const explicitPath = args.googleServices ?? args.positional[0];
  const path = locateGoogleServices(explicitPath);
  let parsed = null;
  let googleServicesError;
  if (path === undefined) {
    googleServicesError =
      explicitPath !== undefined
        ? `File not found: ${explicitPath}`
        : 'No google-services.json found in $GOOGLE_SERVICES_JSON, ./, apps/mobile/ or repo root.';
  } else {
    try {
      parsed = parseGoogleServices(JSON.parse(readFileSync(path, 'utf8')));
    } catch (error) {
      parsed = {
        ok: false,
        error: `Cannot read/parse JSON: ${error instanceof Error ? error.message : String(error)}`,
      };
    }
  }

  const fingerprints = { sha1: [], sha256: [] };
  const fingerprintProblems = [];
  const addSha1 = (value) => {
    const n = normalizeFingerprint(value);
    if (n.length === 40 && !fingerprints.sha1.includes(n)) fingerprints.sha1.push(n);
    else if (n.length !== 40)
      fingerprintProblems.push(`--sha1 value is not a SHA-1: ${value.trim()}`);
  };
  args.sha1.forEach(addSha1);
  for (const value of args.sha256) {
    const n = normalizeFingerprint(value);
    if (n.length === 64) {
      if (!fingerprints.sha256.includes(n)) fingerprints.sha256.push(n);
    } else fingerprintProblems.push(`--sha256 value is not a SHA-256: ${value.trim()}`);
  }
  for (const file of args.fpFiles) {
    const extracted = extractFingerprints(readTextOrStdin(file));
    if (extracted.sha1.length + extracted.sha256.length === 0) {
      fingerprintProblems.push(`No SHA-1/SHA-256 found in ${file}`);
    }
    for (const n of extracted.sha1) if (!fingerprints.sha1.includes(n)) fingerprints.sha1.push(n);
    for (const n of extracted.sha256)
      if (!fingerprints.sha256.includes(n)) fingerprints.sha256.push(n);
  }

  const { found, notes } = collectWebClientIds(args);
  const checks = runChecks({
    parsed,
    googleServicesPath: path,
    googleServicesError,
    packageName: args.pkg ?? packageFromAppConfig() ?? DEFAULT_PACKAGE_NAME,
    webClientIds: found,
    sha1: fingerprints.sha1,
    sha256: fingerprints.sha256,
  });
  for (const note of [...notes, ...fingerprintProblems]) {
    checks.push({ id: 'input-note', status: 'warn', title: note });
  }

  if (args.json) {
    console.log(JSON.stringify({ summary: summarize(checks), checks }, null, 2));
  } else {
    console.log('WildWindow Android Google Sign-In diagnostic (diagnoses only; fixes nothing)\n');
    console.log(formatReport(checks));
  }
  return summarize(checks).failed > 0 ? 1 : 0;
}

process.exitCode = main();
