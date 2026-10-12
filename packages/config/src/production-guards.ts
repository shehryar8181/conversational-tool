/**
 * Production startup guards (M55).
 * Fail closed on unsafe loopback / development placeholders.
 * Never include secret values in error messages.
 */

import { getOptionalEnv } from './runtime-config.js';

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '0.0.0.0']);

const DEV_PLACEHOLDER_FRAGMENTS = [
  'local_dev_only',
  'change_me',
  'replace-with',
  'saas_dev',
  'development-only',
] as const;

function allowLoopback(): boolean {
  const raw = getOptionalEnv('PRODUCTION_ALLOW_LOOPBACK');
  return raw === 'true' || raw === '1';
}

function hostnameOf(urlValue: string, label: string): string {
  try {
    return new URL(urlValue).hostname.toLowerCase();
  } catch {
    throw new Error(`${label} is malformed.`);
  }
}

function assertNotLoopbackUrl(urlValue: string, label: string): void {
  const host = hostnameOf(urlValue, label);
  if (LOOPBACK_HOSTS.has(host) && !allowLoopback()) {
    throw new Error(
      `${label} must not target a loopback host in production. Set a private service hostname or enable PRODUCTION_ALLOW_LOOPBACK=true only for isolated local rehearsal.`,
    );
  }
}

function assertNoDevPlaceholder(value: string | undefined, label: string): void {
  if (!value) {
    return;
  }
  const lower = value.toLowerCase();
  for (const fragment of DEV_PLACEHOLDER_FRAGMENTS) {
    if (lower.includes(fragment)) {
      throw new Error(`${label} must not use a development placeholder in production.`);
    }
  }
}

export interface ProductionRuntimeGuardOptions {
  readonly databaseUrl: string;
  readonly redisUrl: string;
  /** When set, must not be loopback unless PRODUCTION_ALLOW_LOOPBACK=true. */
  readonly authBaseUrl?: string;
  readonly corsOrigins?: readonly string[];
  readonly queuePrefix?: string;
}

/**
 * Apply production-only infrastructure guards after individual config modules load.
 * Safe to call only when NODE_ENV/runtime environment is production.
 */
export function assertProductionRuntimeGuards(options: ProductionRuntimeGuardOptions): void {
  assertNotLoopbackUrl(options.databaseUrl, 'DATABASE_URL');
  assertNotLoopbackUrl(options.redisUrl, 'REDIS_URL');
  if (options.authBaseUrl) {
    assertNotLoopbackUrl(options.authBaseUrl, 'BETTER_AUTH_URL');
  }

  assertNoDevPlaceholder(options.databaseUrl, 'DATABASE_URL');
  assertNoDevPlaceholder(options.redisUrl, 'REDIS_URL');

  for (const origin of options.corsOrigins ?? []) {
    try {
      const host = new URL(origin).hostname.toLowerCase();
      if (LOOPBACK_HOSTS.has(host) && !allowLoopback()) {
        throw new Error(
          'API_CORS_ORIGINS must not rely on loopback origins in production without PRODUCTION_ALLOW_LOOPBACK=true.',
        );
      }
    } catch (error) {
      if (error instanceof Error && error.message.startsWith('API_CORS_ORIGINS')) {
        throw error;
      }
      throw new Error('API_CORS_ORIGINS contains an invalid origin.');
    }
  }

  const prefix = options.queuePrefix ?? getOptionalEnv('QUEUE_PREFIX');
  if (prefix && /development/i.test(prefix)) {
    throw new Error('QUEUE_PREFIX must not use a development prefix in production.');
  }

  const postgresPassword = getOptionalEnv('POSTGRES_PASSWORD');
  assertNoDevPlaceholder(postgresPassword, 'POSTGRES_PASSWORD');
}
