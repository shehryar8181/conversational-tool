import { spawnSync } from 'node:child_process';
import path from 'node:path';

/**
 * Grant SUPER_ADMIN to an existing user in the isolated E2E test database.
 * Spawns the mjs CLI so Playwright's CJS loader never evaluates import.meta.
 */
export async function grantSuperAdminForEmail(email: string): Promise<void> {
  const script = path.resolve(process.cwd(), 'e2e/helpers/grant-admin.mjs');
  const result = spawnSync(process.execPath, [script, email], {
    cwd: path.resolve(process.cwd(), '../..'),
    env: process.env,
    stdio: 'inherit',
    shell: false,
  });
  if (result.status !== 0) {
    throw new Error(`Failed to grant admin for ${email}`);
  }
}
