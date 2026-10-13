import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

function resolveE2eDatabaseUrl() {
  const explicit = process.env.E2E_DATABASE_URL ?? process.env.DATABASE_TEST_URL;
  if (explicit) {
    assertTestDatabaseUrl(explicit);
    return explicit;
  }
  const base = process.env.DATABASE_URL;
  if (!base) {
    throw new Error('DATABASE_URL or DATABASE_TEST_URL is required for E2E.');
  }
  const url = new URL(base);
  const current = url.pathname.replace(/^\//, '') || 'conversational_tool';
  if (current.endsWith('_test')) {
    return base;
  }
  url.pathname = `/${current}_test`;
  const derived = url.toString();
  assertTestDatabaseUrl(derived);
  return derived;
}

function assertTestDatabaseUrl(databaseUrl) {
  const name = new URL(databaseUrl).pathname.replace(/^\//, '');
  if (!name.endsWith('_test')) {
    throw new Error(`Refusing E2E against non-test database "${name}".`);
  }
}

export default function globalSetup() {
  const databaseUrl = resolveE2eDatabaseUrl();
  process.env.DATABASE_URL = databaseUrl;
  process.env.DATABASE_TEST_URL = databaseUrl;

  const result = spawnSync('pnpm', ['--filter', '@project/db', 'ensure-test-database'], {
    cwd: repoRoot,
    env: process.env,
    stdio: 'inherit',
    shell: true,
  });

  if (result.status !== 0) {
    throw new Error(`Desktop E2E database setup failed (${result.status ?? 'unknown'})`);
  }
}
