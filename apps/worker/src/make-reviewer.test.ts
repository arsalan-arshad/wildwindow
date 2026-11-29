import { createDb, migrationsFolder, runMigrations, users } from '@wildwindow/db';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { runMakeReviewer, runRevokeReviewer } from './make-reviewer.js';

const DATABASE_URL =
  process.env['DATABASE_URL'] ?? 'postgresql://postgres:postgres@localhost:5432/wildwindow';

const EMAIL = 'make-reviewer-test@example.com';

describe('make-reviewer / revoke-reviewer', () => {
  const { db, pool } = createDb({ connectionString: DATABASE_URL });

  beforeAll(async () => {
    await runMigrations(DATABASE_URL, migrationsFolder());
  });

  beforeEach(async () => {
    await db.delete(users).where(eq(users.email, EMAIL));
  });

  afterAll(async () => {
    await db.delete(users).where(eq(users.email, EMAIL));
    await pool.end();
  });

  it('promotes an existing user to reviewer with a region', async () => {
    const [inserted] = await db
      .insert(users)
      .values({
        firebaseUid: `make-reviewer-uid-${String(Date.now())}`,
        email: EMAIL,
        displayName: 'WildScot Reviewer',
        role: 'user',
      })
      .returning({ id: users.id });
    expect(inserted).toBeDefined();

    const result = await runMakeReviewer({
      email: '  Make-Reviewer-Test@Example.com ',
      region: 'scotland',
      env: { DATABASE_URL },
    });

    expect(result).toMatchObject({
      userId: inserted?.id,
      email: EMAIL,
      role: 'reviewer',
      reviewerRegion: 'scotland',
      alreadyReviewer: false,
    });

    const rows = await db
      .select({ role: users.role, reviewerRegion: users.reviewerRegion })
      .from(users)
      .where(eq(users.email, EMAIL));
    expect(rows[0]?.role).toBe('reviewer');
    expect(rows[0]?.reviewerRegion).toBe('scotland');
  });

  it('is idempotent when already reviewer for the same region', async () => {
    await db.insert(users).values({
      firebaseUid: `make-reviewer-uid-idem-${String(Date.now())}`,
      email: EMAIL,
      role: 'reviewer',
      reviewerRegion: 'sindh',
    });

    const result = await runMakeReviewer({
      email: EMAIL,
      region: 'sindh',
      env: { DATABASE_URL },
    });
    expect(result.alreadyReviewer).toBe(true);
    expect(result.reviewerRegion).toBe('sindh');
  });

  it('refuses to demote an admin', async () => {
    await db.insert(users).values({
      firebaseUid: `make-reviewer-uid-admin-${String(Date.now())}`,
      email: EMAIL,
      role: 'admin',
    });

    await expect(
      runMakeReviewer({
        email: EMAIL,
        region: 'scotland',
        env: { DATABASE_URL },
      }),
    ).rejects.toThrow(/is an admin/);
  });

  it('revokes reviewer back to user', async () => {
    await db.insert(users).values({
      firebaseUid: `revoke-reviewer-uid-${String(Date.now())}`,
      email: EMAIL,
      role: 'reviewer',
      reviewerRegion: 'scotland',
    });

    const result = await runRevokeReviewer({
      email: EMAIL,
      env: { DATABASE_URL },
    });
    expect(result).toMatchObject({
      email: EMAIL,
      role: 'user',
      wasReviewer: true,
    });

    const rows = await db
      .select({ role: users.role, reviewerRegion: users.reviewerRegion })
      .from(users)
      .where(eq(users.email, EMAIL));
    expect(rows[0]?.role).toBe('user');
    expect(rows[0]?.reviewerRegion).toBeNull();
  });
});
