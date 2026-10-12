import {
  assertProductionRuntimeGuards,
  loadDatabaseConfig,
  loadQueueConfig,
  loadRedisConfig,
  loadRuntimeConfig,
  type QueueConfig,
  type RedisConfig,
} from '@project/config';

export interface WorkerConfig {
  environment: ReturnType<typeof loadRuntimeConfig>['environment'];
  serviceName: 'worker';
  redis: RedisConfig;
  queue: QueueConfig;
}

export function loadWorkerConfig(): WorkerConfig {
  const runtime = loadRuntimeConfig('worker');
  const redis = loadRedisConfig();
  const queue = loadQueueConfig();

  if (runtime.environment === 'production') {
    const database = loadDatabaseConfig();
    assertProductionRuntimeGuards({
      databaseUrl: database.databaseUrl,
      redisUrl: redis.redisUrl,
      queuePrefix: queue.prefix,
    });
  }

  return {
    environment: runtime.environment,
    serviceName: 'worker',
    redis,
    queue,
  };
}
