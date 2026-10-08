import { checkDatabaseHealth, type DatabaseHandle } from '@project/db';
import {
  healthStatusSchema,
  livenessStatusSchema,
  type HealthStatusInput,
  type LivenessStatusInput,
} from '@project/validation';

import type { ApiConfig } from '../config/api-config.js';
import type { ApiRedisService } from './redis-service.js';

export interface HealthCheckResult {
  payload: HealthStatusInput;
  healthy: boolean;
}

export class HealthService {
  constructor(
    private readonly config: ApiConfig,
    private readonly database: DatabaseHandle,
    private readonly redisService: ApiRedisService,
  ) {}

  liveness(): LivenessStatusInput {
    return livenessStatusSchema.parse({
      status: 'ok',
      service: this.config.serviceName,
      environment: this.config.environment,
    });
  }

  async readiness(): Promise<HealthCheckResult> {
    const [databaseHealth, redisHealth] = await Promise.all([
      checkDatabaseHealth(this.database),
      this.redisService.health(),
    ]);

    const healthy = databaseHealth.status === 'ok' && redisHealth.status === 'ok';

    const payload = healthStatusSchema.parse({
      status: healthy ? 'ok' : 'error',
      service: this.config.serviceName,
      environment: this.config.environment,
      dependencies: {
        database: databaseHealth.status,
        redis: redisHealth.status,
      },
    });

    return { payload, healthy };
  }

  /**
   * Backward-compatible composite health check (same shape as M4 `/health`).
   */
  async health(): Promise<HealthCheckResult> {
    return this.readiness();
  }
}

export function createHealthService(
  config: ApiConfig,
  database: DatabaseHandle,
  redisService: ApiRedisService,
): HealthService {
  return new HealthService(config, database, redisService);
}
