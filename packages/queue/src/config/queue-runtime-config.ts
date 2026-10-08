import {
  getOptionalEnv,
  loadQueueConfig,
  loadRedisConfig,
  type QueueConfig,
  type RedisConfig,
} from '@project/config';

export interface QueueRuntimeConfig {
  redis: RedisConfig;
  queue: QueueConfig;
  enableTestJobs: boolean;
}

export function loadQueueRuntimeConfig(options?: {
  test?: boolean;
  enableTestJobs?: boolean;
}): QueueRuntimeConfig {
  const queue = loadQueueConfig({ test: options?.test });
  const redis = loadRedisConfig();
  const enableTestJobs =
    options?.enableTestJobs === true ||
    options?.test === true ||
    getOptionalEnv('QUEUE_ENABLE_TEST_JOBS') === 'true' ||
    getOptionalEnv('NODE_ENV') === 'test';

  return {
    redis,
    queue,
    enableTestJobs,
  };
}
