import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

/**
 * Load `.env` into process.env without overriding existing values.
 * Does not print secret values.
 */
export function loadEnvFile() {
  const envPath = path.join(repoRoot, '.env');
  if (!existsSync(envPath)) {
    return { loaded: false, envPath, repoRoot };
  }

  const content = readFileSync(envPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) {
      continue;
    }

    const separator = line.indexOf('=');
    if (separator <= 0) {
      continue;
    }

    const key = line.slice(0, separator).trim();
    let value = line.slice(separator + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }

  return { loaded: true, envPath, repoRoot };
}

export function getRepoRoot() {
  return repoRoot;
}

export function getInfraDefaults() {
  return {
    POSTGRES_DB: process.env.POSTGRES_DB ?? 'conversational_tool',
    POSTGRES_USER: process.env.POSTGRES_USER ?? 'saas_dev',
    POSTGRES_PASSWORD: process.env.POSTGRES_PASSWORD ?? 'local_dev_only_change_me',
    POSTGRES_PORT: process.env.POSTGRES_PORT ?? '5432',
    REDIS_PORT: process.env.REDIS_PORT ?? '6379',
    DATABASE_URL:
      process.env.DATABASE_URL ??
      'postgresql://saas_dev:local_dev_only_change_me@localhost:5432/conversational_tool',
    REDIS_URL: process.env.REDIS_URL ?? 'redis://localhost:6379',
  };
}
