import {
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
  return {
    environment: runtime.environment,
    serviceName: 'worker',
    redis: loadRedisConfig(),
    queue: loadQueueConfig(),
  };
}
