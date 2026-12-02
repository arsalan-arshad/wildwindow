import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const cssPath = join(dirname(fileURLToPath(import.meta.url)), 'globals.css');
const css = readFileSync(cssPath, 'utf8');

describe('web theme (visual refresh)', () => {
  it('stays light-first without prefers-color-scheme dark remapping', () => {
    expect(css).toContain('color-scheme: light');
    expect(css).not.toMatch(/@media\s*\(\s*prefers-color-scheme:\s*dark\s*\)/);
  });

  it('exposes shared button and state utilities', () => {
    for (const selector of [
      '.btn-primary',
      '.btn-secondary',
      '.btn-accent',
      '.btn-danger',
      '.ui-input',
      '.ui-panel',
      '.ui-alert-error',
      '.ui-empty',
      '.ui-loading',
      '.admin-shell',
    ]) {
      expect(css).toContain(selector);
    }
  });

  it('keeps forest + gold tokens (not purple/cream-terracotta defaults)', () => {
    expect(css).toContain('--color-forest-800');
    expect(css).toContain('--color-gold:');
    expect(css).not.toMatch(/#7c3aed|#a78bfa|#F4F1EA|#c45c26/i);
  });
});
