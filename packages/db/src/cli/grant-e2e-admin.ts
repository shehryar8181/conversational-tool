#!/usr/bin/env node
/**
 * Grant SUPER_ADMIN to an existing user in the configured database (E2E helper).
 * Usage: pnpm --filter @project/db exec tsx src/cli/grant-e2e-admin.ts --email user@example.com
 */
import '../load-root-env.js';

import { eq } from 'drizzle-orm';

import { createDatabase } from '../client/connection.js';
import { AdminUsersRepository } from '../repositories/admin-users-repository.js';
import { users } from '../schema/users.js';

function parseEmail(argv: string[]): string | undefined {
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--email') {
      return argv[i + 1];
    }
    if (argv[i]?.startsWith('--email=')) {
      return argv[i]!.slice('--email='.length);
    }
  }
  return undefined;
}

async function main(): Promise<void> {
  const emailRaw = parseEmail(process.argv.slice(2));
  if (!emailRaw) {
    console.error('Usage: grant-e2e-admin --email <existing-user-email>');
    process.exitCode = 1;
    return;
  }
  const email = emailRaw.trim().toLowerCase();
  const handle = createDatabase();
  try {
    const [user] = await handle.db.select().from(users).where(eq(users.email, email)).limit(1);
    if (!user) {
      throw new Error(`User not found: ${email}`);
    }
    await handle.db.update(users).set({ emailVerified: true }).where(eq(users.id, user.id));
    const repo = new AdminUsersRepository(handle.db);
    const existing = await repo.findByUserId(user.id);
    if (!existing) {
      await repo.create({ userId: user.id, role: 'SUPER_ADMIN', status: 'ACTIVE' });
    } else if (existing.status !== 'ACTIVE') {
      await repo.updateStatus(existing.id, { status: 'ACTIVE' });
    }
    console.log(JSON.stringify({ status: 'ok', email, userId: user.id }));
  } finally {
    await handle.close();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Unknown failure';
  console.error(JSON.stringify({ status: 'error', message }));
  process.exitCode = 1;
});
