import { Redis, type RedisOptions } from 'ioredis';

import type { RedisConfig } from '@project/config';

import { RedisError } from '../errors/redis-error.js';

export type RedisConnectionPurpose = 'GENERAL' | 'QUEUE_PRODUCER' | 'WORKER';

export function createRedisOptions(
  config: RedisConfig,
  purpose: RedisConnectionPurpose,
): RedisOptions {
  return {
    // Never use ioredis keyPrefix with BullMQ connections.
    maxRetriesPerRequest: purpose === 'WORKER' ? null : 1,
    enableReadyCheck: true,
    connectTimeout: config.connectTimeoutMs,
    commandTimeout: purpose === 'WORKER' ? undefined : config.commandTimeoutMs,
    lazyConnect: true,
    retryStrategy: (times) => {
      if (purpose === 'QUEUE_PRODUCER' || purpose === 'GENERAL') {
        if (times > config.retryLimit) {
          return null;
        }
        return Math.min(times * 200, 1_000);
      }

      // Worker: keep trying so the process can recover after Redis restarts.
      return Math.min(times * 500, 5_000);
    },
  };
}

export function createRedisClient(config: RedisConfig, purpose: RedisConnectionPurpose): Redis {
  try {
    return new Redis(config.redisUrl, createRedisOptions(config, purpose));
  } catch (error) {
    throw new RedisError('CONFIGURATION', 'Failed to create Redis client.', error);
  }
}

export async function connectRedis(client: Redis): Promise<void> {
  if (client.status === 'ready') {
    return;
  }

  if (client.status === 'wait' || client.status === 'end' || client.status === 'close') {
    await client.connect();
  }

  if ((client.status as string) === 'ready') {
    return;
  }

  await new Promise<void>((resolve, reject) => {
    const onReady = (): void => {
      cleanup();
      resolve();
    };
    const onError = (error: Error): void => {
      cleanup();
      reject(error);
    };
    const cleanup = (): void => {
      client.off('ready', onReady);
      client.off('error', onError);
    };
    client.once('ready', onReady);
    client.once('error', onError);
  });
}

export async function closeRedisClient(client: Redis): Promise<void> {
  try {
    client.removeAllListeners();
    // Keep a no-op error handler so late reconnect attempts cannot crash the process.
    client.on('error', () => undefined);
    if (client.status === 'end') {
      return;
    }
    await client.quit().catch(() => {
      client.disconnect(false);
    });
  } catch {
    client.disconnect(false);
  }
}
