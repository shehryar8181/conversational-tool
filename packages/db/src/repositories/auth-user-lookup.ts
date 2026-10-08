import { eq } from 'drizzle-orm';

import type { AppDatabase } from '../client/connection.js';
import type { TransactionClient } from '../client/transaction.js';
import { normalizeEmail } from '../lib/email-normalize.js';
import { users } from '../schema/users.js';

type DbExecutor = AppDatabase | TransactionClient;

export interface UserAuthStatusRow {
  id: string;
  email: string;
  displayName: string | null;
  avatarUrl: string | null;
  emailVerified: boolean;
  status: 'ACTIVE' | 'DISABLED';
  deletedAt: Date | null;
}

/**
 * Load user fields needed for authentication policy checks.
 * Includes disabled and soft-deleted rows (callers enforce eligibility).
 */
export async function findUserAuthStatusById(
  db: DbExecutor,
  userId: string,
): Promise<UserAuthStatusRow | null> {
  const [row] = await db
    .select({
      id: users.id,
      email: users.email,
      displayName: users.displayName,
      avatarUrl: users.avatarUrl,
      emailVerified: users.emailVerified,
      status: users.status,
      deletedAt: users.deletedAt,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return row ?? null;
}

export async function findUserAuthStatusByEmail(
  db: DbExecutor,
  email: string,
): Promise<UserAuthStatusRow | null> {
  const normalized = normalizeEmail(email);
  const [row] = await db
    .select({
      id: users.id,
      email: users.email,
      displayName: users.displayName,
      avatarUrl: users.avatarUrl,
      emailVerified: users.emailVerified,
      status: users.status,
      deletedAt: users.deletedAt,
    })
    .from(users)
    .where(eq(users.email, normalized))
    .limit(1);
  return row ?? null;
}
