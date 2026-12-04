export const DEFAULT_PACKAGE_NAME: string;
export const WEB_CLIENT_ID_ENV: string;
export const ALL_PASS_HINTS: string[];

export function normalizeFingerprint(value: unknown): string;
export function fingerprintKind(normalized: string): 'sha1' | 'sha256' | null;
export function formatFingerprint(normalized: string): string;
export function extractFingerprints(text: string): { sha1: string[]; sha256: string[] };
export function parseEnvFileValue(text: string, key: string): string | undefined;
export function parseEasEnvOutput(text: string, key: string): string | undefined;
export function projectNumberOfClientId(clientId: string): string | undefined;

export interface OAuthClient {
  clientType: number;
  clientId: string;
  source: string;
  clientIndex: number;
  androidPackage: string | undefined;
  certificateHash: string | undefined;
}
export type ParsedGoogleServices =
  | {
      ok: true;
      projectId: string | undefined;
      projectNumber: string | undefined;
      androidApps: { packageName: string; index: number }[];
      oauthClients: OAuthClient[];
    }
  | { ok: false; error: string };
export function parseGoogleServices(json: unknown): ParsedGoogleServices;

export type CheckStatus = 'pass' | 'fail' | 'warn' | 'skip' | 'info';
export interface Check {
  id: string;
  status: CheckStatus;
  title: string;
  detail?: string;
  next?: string;
}
export interface RunChecksInput {
  parsed: ParsedGoogleServices | null;
  googleServicesPath: string | undefined;
  googleServicesError?: string | undefined;
  packageName: string;
  webClientIds: { source: string; value: string }[];
  sha1: string[];
  sha256: string[];
}
export function runChecks(input: RunChecksInput): Check[];
export function summarize(checks: Check[]): { failed: number; passed: number; warned: number };
export function formatReport(checks: Check[]): string;
