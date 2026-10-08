import { afterAll, describe, expect, it } from 'vitest';

import { buildApp } from './app.js';
import { loadApiConfig } from './config/api-config.js';

describe('API /health', () => {
  const config = loadApiConfig();
  let app: Awaited<ReturnType<typeof buildApp>>;

  it('returns 200 with the expected JSON shape', async () => {
    app = await buildApp(config);
    const response = await app.inject({ method: 'GET', url: '/health' });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      status: 'ok',
      service: 'api',
      environment: config.environment,
    });
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });
});
