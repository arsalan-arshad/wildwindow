import { resolve } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { WW_DOWNLOAD_DIR_ENV, defaultDownloadDir, repoRoot } from './paths.js';

describe('defaultDownloadDir', () => {
  afterEach(() => {
    delete process.env[WW_DOWNLOAD_DIR_ENV];
  });

  it('defaults to <repoRoot>/data/downloads when WW_DOWNLOAD_DIR is unset', () => {
    const env: NodeJS.ProcessEnv = {};
    expect(defaultDownloadDir(env)).toBe(resolve(repoRoot(), 'data', 'downloads'));
  });

  it('defaults to <repoRoot>/data/downloads when WW_DOWNLOAD_DIR is blank', () => {
    expect(defaultDownloadDir({ [WW_DOWNLOAD_DIR_ENV]: '   ' })).toBe(
      resolve(repoRoot(), 'data', 'downloads'),
    );
  });

  it('uses WW_DOWNLOAD_DIR when set (absolute)', () => {
    expect(defaultDownloadDir({ [WW_DOWNLOAD_DIR_ENV]: '/tmp/ww-downloads' })).toBe(
      '/tmp/ww-downloads',
    );
  });

  it('resolves a relative WW_DOWNLOAD_DIR against cwd', () => {
    const relative = 'tmp/ww-downloads';
    expect(defaultDownloadDir({ [WW_DOWNLOAD_DIR_ENV]: relative })).toBe(resolve(relative));
  });

  it('trims WW_DOWNLOAD_DIR whitespace', () => {
    expect(defaultDownloadDir({ [WW_DOWNLOAD_DIR_ENV]: '  /var/data/gbif  ' })).toBe(
      '/var/data/gbif',
    );
  });
});
