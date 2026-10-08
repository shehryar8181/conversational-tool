import {
  getOptionalEnv,
  loadDatabaseConfig,
  loadQueueConfig,
  loadRedisConfig,
  loadRuntimeConfig,
  type DatabaseConfig,
  type QueueConfig,
  type RedisConfig,
} from '@project/config';

export interface ApiConfig {
  environment: ReturnType<typeof loadRuntimeConfig>['environment'];
  port: number;
  serviceName: 'api';
  database: DatabaseConfig;
  redis: RedisConfig;
  queue: QueueConfig;
}

export function loadApiConfig(): ApiConfig {
  const runtime = loadRuntimeConfig('api');
  const portValue = getOptionalEnv('PORT') ?? '3001';
  const port = Number.parseInt(portValue, 10);
  const database = loadDatabaseConfig();
  const redis = loadRedisConfig();
  const queue = loadQueueConfig();

  return {
    environment: runtime.environment,
    port: Number.isFinite(port) ? port : 3001,
    serviceName: 'api',
    database,
    redis,
    queue,
  };
}
