import { describe, expect, it } from 'vitest';

import { applyApprovedSignOffs } from './sensitivity-export.js';

import type { SensitiveSpeciesFile } from './data-schemas.js';

const BASE: SensitiveSpeciesFile = {
  version: 1,
  species: [
    {
      scientificName: 'Lutra lutra',
      region: 'scotland',
      tier: 'protected',
      lockoutMonths: [5, 6],
    },
    {
      scientificName: 'Alcedo atthis',
      region: 'sindh',
      tier: 'open',
    },
  ],
};

describe('applyApprovedSignOffs', () => {
  it('writes reviewer and reviewedAt onto matching rows', () => {
    const result = applyApprovedSignOffs(BASE, [
      {
        scientificName: 'Lutra lutra',
        region: 'scotland',
        reviewer: 'WildScot',
        reviewedAt: '2026-11-29T10:00:00.000Z',
      },
    ]);

    expect(result.updated).toBe(1);
    expect(result.missingInYaml).toEqual([]);
    expect(result.file.species[0]).toMatchObject({
      scientificName: 'Lutra lutra',
      reviewer: 'WildScot',
      reviewedAt: '2026-11-29T10:00:00.000Z',
    });
    expect(result.file.species[1]?.reviewer).toBeUndefined();
  });

  it('reports approved rows missing from YAML', () => {
    const result = applyApprovedSignOffs(BASE, [
      {
        scientificName: 'Missing species',
        region: 'scotland',
        reviewer: 'Someone',
        reviewedAt: '2026-11-29T10:00:00.000Z',
      },
    ]);
    expect(result.updated).toBe(0);
    expect(result.missingInYaml).toHaveLength(1);
  });
});
