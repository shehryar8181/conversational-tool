/**
 * Resolve an isolated Postgres URL for Playwright E2E.
 * Refuses non-`*_test` database names so destructive/collision-prone runs stay safe.
 */
export function resolveE2eDatabaseUrl(): string {
  const explicit = process.env.E2E_DATABASE_URL ?? process.env.DATABASE_TEST_URL;
  if (explicit) {
    assertTestDatabaseUrl(explicit);
    return explicit;
  }

  const base = process.env.DATABASE_URL;
  if (!base) {
    throw new Error(
      'DATABASE_URL or DATABASE_TEST_URL is required for E2E. Copy .env.example and run `pnpm infra:up`.',
    );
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

export function assertTestDatabaseUrl(databaseUrl: string): void {
  const name = new URL(databaseUrl).pathname.replace(/^\//, '');
  if (!name.endsWith('_test')) {
    throw new Error(
      `Refusing E2E against non-test database "${name}". Set DATABASE_TEST_URL to a *_test database.`,
    );
  }
}

export function uniqueEmail(prefix: string): string {
  return `${prefix}.${Date.now()}.${Math.floor(Math.random() * 10_000)}@example.com`;
}

export const E2E_PASSWORD = 'FAKE_PASSWORD_ok12';
