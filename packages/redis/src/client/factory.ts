import type { Redis } from 'ioredis';

import { loadRedisConfig, type RedisConfig } from '@project/config';

import {
  closeRedisClient,
  connectRedis,
  createRedisClient,
  type RedisConnectionPurpose,
} from './connection.js';

export interface RedisClientHandle {
  readonly purpose: RedisConnectionPurpose;
  readonly client: Redis;
  connect(): Promise<void>;
  close(): Promise<void>;
}

const processClients = new Map<RedisConnectionPurpose, RedisClientHandle>();

function createHandle(config: RedisConfig, purpose: RedisConnectionPurpose): RedisClientHandle {
  const client = createRedisClient(config, purpose);

  // Avoid unhandled error events during reconnect / shutdown races.
  client.on('error', () => undefined);

  return {
    purpose,
    client,
    async connect() {
      await connectRedis(client);
    },
    async close() {
      await closeRedisClient(client);
      processClients.delete(purpose);
    },
  };
}

/**
 * Create a Redis client for a specific purpose. Prefer {@link getSharedRedisClient}
 * for process-level reuse.
 */
export function createRedisHandle(
  purpose: RedisConnectionPurpose,
  config: RedisConfig = loadRedisConfig(),
): RedisClientHandle {
  return createHandle(config, purpose);
}

/**
 * Process-level Redis client reuse. One client per purpose per process.
 */
export function getSharedRedisClient(
  purpose: RedisConnectionPurpose,
  config?: RedisConfig,
): RedisClientHandle {
  const existing = processClients.get(purpose);
  if (existing) {
    return existing;
  }

  const handle = createHandle(config ?? loadRedisConfig(), purpose);
  processClients.set(purpose, handle);
  return handle;
}

export async function closeSharedRedisClients(): Promise<void> {
  const handles = [...processClients.values()];
  processClients.clear();
  await Promise.all(handles.map(async (handle) => handle.close()));
}

/**
 * BullMQ-compatible connection options derived from a Redis client.
 * Do not set ioredis keyPrefix on BullMQ connections.
 */
export function toBullMqConnection(handle: RedisClientHandle): Redis {
  return handle.client;
}
