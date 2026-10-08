import { describe, expect, it } from 'vitest';

import type { HealthStatus } from './index.js';

describe('@project/types', () => {
  it('can be imported successfully', () => {
    const health: HealthStatus = {
      status: 'ok',
      service: 'api',
      environment: 'development',
    };

    expect(health.status).toBe('ok');
    expect(health.service).toBe('api');
  });
});
