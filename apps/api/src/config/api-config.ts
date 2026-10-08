import {
  loadApiHttpConfig,
  loadDatabaseConfig,
  loadQueueConfig,
  loadRedisConfig,
  loadRuntimeConfig,
  type ApiHttpConfig,
  type DatabaseConfig,
  type QueueConfig,
  type RedisConfig,
} from '@project/config';

export interface ApiConfig {
  environment: ReturnType<typeof loadRuntimeConfig>['environment'];
  serviceName: 'api';
  host: string;
  port: number;
  corsOrigins: string[];
  bodyLimitBytes: number;
  logLevel: ApiHttpConfig['logLevel'];
  docsEnabled: boolean;
  database: DatabaseConfig;
  redis: RedisConfig;
  queue: QueueConfig;
}

export function loadApiConfig(): ApiConfig {
  const runtime = loadRuntimeConfig('api');
  const http = loadApiHttpConfig({ environment: runtime.environment });

  return {
    environment: runtime.environment,
    serviceName: 'api',
    host: http.host,
    port: http.port,
    corsOrigins: http.corsOrigins,
    bodyLimitBytes: http.bodyLimitBytes,
    logLevel: http.logLevel,
    docsEnabled: http.docsEnabled,
    database: loadDatabaseConfig(),
    redis: loadRedisConfig(),
    queue: loadQueueConfig(),
  };
}
