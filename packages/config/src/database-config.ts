import { z } from 'zod';

import { getOptionalEnv } from './runtime-config.js';

const databaseUrlSchema = z
  .string()
  .min(1, 'DATABASE_URL is required')
  .refine(
    (value) => {
      try {
        const parsed = new URL(value);
        return parsed.protocol === 'postgresql:' || parsed.protocol === 'postgres:';
      } catch {
        return false;
      }
    },
    { message: 'DATABASE_URL must be a valid postgresql:// URL' },
  );

export interface DatabaseConfig {
  databaseUrl: string;
  poolMax: number;
  idleTimeoutMs: number;
  connectionTimeoutMs: number;
  logQueries: boolean;
}

function parsePositiveInt(value: string | undefined, fallback: number): number {
  if (value === undefined) {
    return fallback;
  }
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function buildConfig(databaseUrl: string): DatabaseConfig {
  return {
    databaseUrl,
    poolMax: parsePositiveInt(getOptionalEnv('DB_POOL_MAX'), 10),
    idleTimeoutMs: parsePositiveInt(getOptionalEnv('DB_IDLE_TIMEOUT_MS'), 10_000),
    connectionTimeoutMs: parsePositiveInt(getOptionalEnv('DB_CONNECTION_TIMEOUT_MS'), 5_000),
    logQueries: getOptionalEnv('DB_LOG_QUERIES') === 'true',
  };
}

/**
 * Load and validate database configuration.
 * Never logs or returns credentials in error messages.
 */
export function loadDatabaseConfig(): DatabaseConfig;
export function loadDatabaseConfig(options: { optional: true }): DatabaseConfig | null;
export function loadDatabaseConfig(options?: { optional?: boolean }): DatabaseConfig | null {
  const rawUrl = getOptionalEnv('DATABASE_URL');

  if (!rawUrl) {
    if (options?.optional) {
      return null;
    }
    throw new Error(
      'DATABASE_URL is missing. Copy .env.example to .env and start PostgreSQL with `pnpm infra:up`.',
    );
  }

  const parsedUrl = databaseUrlSchema.safeParse(rawUrl);
  if (!parsedUrl.success) {
    throw new Error(
      'DATABASE_URL is malformed. Expected a postgresql:// URL without exposing credentials in logs.',
    );
  }

  return buildConfig(parsedUrl.data);
}

export function resolveTestDatabaseUrl(): string {
  const explicit = getOptionalEnv('DATABASE_TEST_URL');
  if (explicit) {
    const parsed = databaseUrlSchema.safeParse(explicit);
    if (!parsed.success) {
      throw new Error('DATABASE_TEST_URL is malformed.');
    }
    return parsed.data;
  }

  const base = loadDatabaseConfig();
  const url = new URL(base.databaseUrl);
  const currentDb = url.pathname.replace(/^\//, '') || 'conversational_tool';
  url.pathname = `/${currentDb}_test`;
  return url.toString();
}
