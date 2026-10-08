import type { RedisOptions } from 'ioredis';

import type { RedisConfig } from '@project/config';

import type { RedisConnectionPurpose } from './connection.js';

/**
 * BullMQ-compatible connection options.
 * BullMQ owns these connections — do not share process-level ioredis instances with BullMQ.
 * Never set ioredis keyPrefix here.
 */
export function createBullMqConnectionOptions(
  config: RedisConfig,
  purpose: Extract<RedisConnectionPurpose, 'QUEUE_PRODUCER' | 'WORKER'>,
): RedisOptions {
  const parsed = new URL(config.redisUrl);
  const dbPath = parsed.pathname.replace(/^\//, '');
  const db = dbPath ? Number.parseInt(dbPath, 10) : undefined;

  return {
    host: parsed.hostname,
    port: parsed.port ? Number.parseInt(parsed.port, 10) : 6379,
    username: parsed.username ? decodeURIComponent(parsed.username) : undefined,
    password: parsed.password ? decodeURIComponent(parsed.password) : undefined,
    db: Number.isFinite(db) ? db : undefined,
    tls: parsed.protocol === 'rediss:' ? {} : undefined,
    maxRetriesPerRequest: purpose === 'WORKER' ? null : 1,
    enableReadyCheck: true,
    connectTimeout: config.connectTimeoutMs,
    commandTimeout: purpose === 'WORKER' ? undefined : config.commandTimeoutMs,
    retryStrategy: (times) => {
      if (purpose === 'QUEUE_PRODUCER') {
        if (times > config.retryLimit) {
          return null;
        }
        return Math.min(times * 200, 1_000);
      }
      return Math.min(times * 500, 5_000);
    },
  };
}
