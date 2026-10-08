import { z } from 'zod';

import { getOptionalEnv } from './runtime-config.js';

const redisUrlSchema = z
  .string()
  .min(1, 'REDIS_URL is required')
  .refine(
    (value) => {
      try {
        const parsed = new URL(value);
        return parsed.protocol === 'redis:' || parsed.protocol === 'rediss:';
      } catch {
        return false;
      }
    },
    { message: 'REDIS_URL is invalid' },
  );

export interface RedisConfig {
  redisUrl: string;
  connectTimeoutMs: number;
  commandTimeoutMs: number;
  retryLimit: number;
  logCommands: boolean;
}

function parsePositiveInt(value: string | undefined, fallback: number): number {
  if (value === undefined) {
    return fallback;
  }
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function buildConfig(redisUrl: string): RedisConfig {
  return {
    redisUrl,
    connectTimeoutMs: parsePositiveInt(getOptionalEnv('REDIS_CONNECT_TIMEOUT_MS'), 5_000),
    commandTimeoutMs: parsePositiveInt(getOptionalEnv('REDIS_COMMAND_TIMEOUT_MS'), 3_000),
    retryLimit: parsePositiveInt(getOptionalEnv('REDIS_RETRY_LIMIT'), 3),
    logCommands: getOptionalEnv('REDIS_LOG_COMMANDS') === 'true',
  };
}

export function loadRedisConfig(): RedisConfig;
export function loadRedisConfig(options: { optional: true }): RedisConfig | null;
export function loadRedisConfig(options?: { optional?: boolean }): RedisConfig | null {
  const rawUrl = getOptionalEnv('REDIS_URL');

  if (!rawUrl) {
    if (options?.optional) {
      return null;
    }
    throw new Error(
      'REDIS_URL is missing. Copy .env.example to .env and start Redis with `pnpm infra:up`.',
    );
  }

  const parsed = redisUrlSchema.safeParse(rawUrl);
  if (!parsed.success) {
    throw new Error('REDIS_URL is invalid.');
  }

  return buildConfig(parsed.data);
}

/**
 * Ensure Redis URL looks local/test before destructive or integration test use.
 */
export function assertLocalRedisUrl(redisUrl: string): void {
  const parsed = new URL(redisUrl);
  const host = parsed.hostname.toLowerCase();
  if (host !== 'localhost' && host !== '127.0.0.1' && host !== '::1' && host !== 'redis') {
    throw new Error('Refusing to run Redis integration tests against a non-local host.');
  }
}
