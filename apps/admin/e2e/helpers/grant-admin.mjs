import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const email = process.argv[2];
if (!email) {
  console.error('Usage: node grant-admin.mjs <email>');
  process.exit(1);
}

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');

function resolveE2eDatabaseUrl() {
  const explicit = process.env.E2E_DATABASE_URL ?? process.env.DATABASE_TEST_URL;
  if (explicit) return explicit;
  const base = process.env.DATABASE_URL;
  if (!base) throw new Error('DATABASE_URL missing');
  const url = new URL(base);
  const current = url.pathname.replace(/^\//, '') || 'conversational_tool';
  if (current.endsWith('_test')) return base;
  url.pathname = `/${current}_test`;
  return url.toString();
}

const databaseUrl = resolveE2eDatabaseUrl();
process.env.DATABASE_URL = databaseUrl;
process.env.DATABASE_TEST_URL = databaseUrl;

const result = spawnSync(
  'pnpm',
  ['--filter', '@project/db', 'exec', 'tsx', 'src/cli/grant-e2e-admin.ts', '--email', email],
  { cwd: repoRoot, env: process.env, stdio: 'inherit', shell: true },
);
process.exit(result.status ?? 1);
