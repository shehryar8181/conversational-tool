import { loadRuntimeConfig } from '@project/config';

export interface WorkerConfig {
  environment: ReturnType<typeof loadRuntimeConfig>['environment'];
  serviceName: 'worker';
}

export function loadWorkerConfig(): WorkerConfig {
  const runtime = loadRuntimeConfig('worker');
  return {
    environment: runtime.environment,
    serviceName: 'worker',
  };
}
