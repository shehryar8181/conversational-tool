import { getOptionalEnv, loadRuntimeConfig } from '@project/config';

export interface ApiConfig {
  environment: ReturnType<typeof loadRuntimeConfig>['environment'];
  port: number;
  serviceName: 'api';
}

export function loadApiConfig(): ApiConfig {
  const runtime = loadRuntimeConfig('api');
  const portValue = getOptionalEnv('PORT') ?? '3001';
  const port = Number.parseInt(portValue, 10);

  return {
    environment: runtime.environment,
    port: Number.isFinite(port) ? port : 3001,
    serviceName: 'api',
  };
}
