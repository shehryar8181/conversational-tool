import { getOptionalEnv, loadDatabaseConfig, loadRuntimeConfig } from '@project/config';
import type { DatabaseConfig } from '@project/config';

export interface ApiConfig {
  environment: ReturnType<typeof loadRuntimeConfig>['environment'];
  port: number;
  serviceName: 'api';
  database: DatabaseConfig;
}

export function loadApiConfig(): ApiConfig {
  const runtime = loadRuntimeConfig('api');
  const portValue = getOptionalEnv('PORT') ?? '3001';
  const port = Number.parseInt(portValue, 10);
  const database = loadDatabaseConfig();

  return {
    environment: runtime.environment,
    port: Number.isFinite(port) ? port : 3001,
    serviceName: 'api',
    database,
  };
}
