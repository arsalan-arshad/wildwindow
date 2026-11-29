import { createDb, users } from '@wildwindow/db';
import { loadEnv, RegionIdSchema, type RegionId } from '@wildwindow/shared';
import { sql } from 'drizzle-orm';
import { z } from 'zod';

const makeReviewerEnvSchema = z.object({
  /** Owner / migrations URL — ww_worker has no DML on app.users (§6.3). */
  DATABASE_URL: z.string().min(1),
});

export type MakeReviewerOptions = {
  readonly email: string;
  readonly region: RegionId;
  readonly env?: z.infer<typeof makeReviewerEnvSchema>;
};

export type MakeReviewerResult = {
  readonly userId: string;
  readonly email: string;
  readonly role: 'reviewer';
  readonly reviewerRegion: RegionId;
  readonly alreadyReviewer: boolean;
};

export type RevokeReviewerOptions = {
  readonly email: string;
  readonly env?: z.infer<typeof makeReviewerEnvSchema>;
};

export type RevokeReviewerResult = {
  readonly userId: string;
  readonly email: string;
  readonly role: 'user';
  readonly wasReviewer: boolean;
};

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Set `app.users.role = 'reviewer'` with an assigned beta region.
 * Email must already exist from a prior Firebase Auth upsert.
 * Refuses to demote an admin — revoke admin first if intentional.
 */
export async function runMakeReviewer(options: MakeReviewerOptions): Promise<MakeReviewerResult> {
  const env = options.env ?? loadEnv(makeReviewerEnvSchema);
  const email = normalizeEmail(options.email);
  if (email.length === 0 || !email.includes('@')) {
    throw new Error(`make-reviewer: invalid email (${options.email})`);
  }
  const region = RegionIdSchema.parse(options.region);

  const { db, pool } = createDb({ connectionString: env.DATABASE_URL });
  try {
    const existing = await db
      .select({
        id: users.id,
        email: users.email,
        role: users.role,
        reviewerRegion: users.reviewerRegion,
      })
      .from(users)
      .where(sql`lower(${users.email}) = ${email}`)
      .limit(1);

    const row = existing[0];
    if (row === undefined) {
      throw new Error(
        `make-reviewer: no user with email ${email} — they must sign in once so the API can upsert app.users`,
      );
    }

    if (row.role === 'admin') {
      throw new Error(
        `make-reviewer: ${email} is an admin — refuse to demote; revoke admin first if intentional`,
      );
    }

    if (row.role === 'reviewer' && row.reviewerRegion === region) {
      return {
        userId: row.id,
        email,
        role: 'reviewer',
        reviewerRegion: region,
        alreadyReviewer: true,
      };
    }

    const [updated] = await db
      .update(users)
      .set({ role: 'reviewer', reviewerRegion: region })
      .where(sql`lower(${users.email}) = ${email}`)
      .returning({ id: users.id });

    if (updated === undefined) {
      throw new Error(`make-reviewer: failed to update user ${email}`);
    }

    return {
      userId: updated.id,
      email,
      role: 'reviewer',
      reviewerRegion: region,
      alreadyReviewer: false,
    };
  } finally {
    await pool.end();
  }
}

/**
 * Clear reviewer role back to `user` and drop `reviewer_region`.
 * No-op (still success) when the user is already a plain user.
 * Refuses to touch admins.
 */
export async function runRevokeReviewer(
  options: RevokeReviewerOptions,
): Promise<RevokeReviewerResult> {
  const env = options.env ?? loadEnv(makeReviewerEnvSchema);
  const email = normalizeEmail(options.email);
  if (email.length === 0 || !email.includes('@')) {
    throw new Error(`revoke-reviewer: invalid email (${options.email})`);
  }

  const { db, pool } = createDb({ connectionString: env.DATABASE_URL });
  try {
    const existing = await db
      .select({
        id: users.id,
        email: users.email,
        role: users.role,
      })
      .from(users)
      .where(sql`lower(${users.email}) = ${email}`)
      .limit(1);

    const row = existing[0];
    if (row === undefined) {
      throw new Error(
        `revoke-reviewer: no user with email ${email} — they must sign in once so the API can upsert app.users`,
      );
    }

    if (row.role === 'admin') {
      throw new Error(`revoke-reviewer: ${email} is an admin — refuse to change admin accounts`);
    }

    if (row.role !== 'reviewer') {
      return {
        userId: row.id,
        email,
        role: 'user',
        wasReviewer: false,
      };
    }

    const [updated] = await db
      .update(users)
      .set({ role: 'user', reviewerRegion: null })
      .where(sql`lower(${users.email}) = ${email}`)
      .returning({ id: users.id });

    if (updated === undefined) {
      throw new Error(`revoke-reviewer: failed to update user ${email}`);
    }

    return {
      userId: updated.id,
      email,
      role: 'user',
      wasReviewer: true,
    };
  } finally {
    await pool.end();
  }
}
