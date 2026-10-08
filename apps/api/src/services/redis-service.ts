import type { RedisConfig } from '@project/config';
import {
  checkRedisHealth,
  createRedisHandle,
  type RedisClientHandle,
  type RedisHealthResult,
} from '@project/redis';

/**
 * Process-level Redis access for the API (health + shared connectivity).
 */
export class ApiRedisService {
  private readonly handle: RedisClientHandle;

  constructor(configOrHandle: RedisConfig | RedisClientHandle) {
    this.handle =
      'client' in configOrHandle ? configOrHandle : createRedisHandle('GENERAL', configOrHandle);
  }

  async connect(): Promise<void> {
    await this.handle.connect();
  }

  async health(): Promise<RedisHealthResult> {
    return checkRedisHealth(this.handle.client);
  }

  async close(): Promise<void> {
    await this.handle.close();
  }
}

export function createApiRedisService(config: RedisConfig): ApiRedisService {
  return new ApiRedisService(config);
}
