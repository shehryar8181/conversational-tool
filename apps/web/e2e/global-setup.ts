import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Prepare the isolated *_test database via a tsx subprocess (Playwright's
 * loader cannot reliably resolve workspace package exports).
 */
export default function globalSetup(): void {
  const script = path.join(path.dirname(fileURLToPath(import.meta.url)), 'ensure-test-db.mjs');
  const result = spawnSync(process.execPath, [script], {
    cwd: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'),
    env: process.env,
    stdio: 'inherit',
    shell: false,
  });
  if (result.status !== 0) {
    throw new Error(`E2E database setup failed with exit code ${result.status ?? 'unknown'}`);
  }
}
