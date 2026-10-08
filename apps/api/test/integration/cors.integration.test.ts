import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { buildTestApp, type TestAppBundle } from '../helpers/build-test-app.js';

describe('API CORS policy', () => {
  let bundle: TestAppBundle;

  beforeAll(async () => {
    bundle = await buildTestApp({
      config: {
        corsOrigins: ['http://localhost:3000', 'http://localhost:3002'],
      },
    });
  }, 60_000);

  afterAll(async () => {
    await bundle.close();
  });

  it('allows configured web origin with credentials', async () => {
    const response = await bundle.app.inject({
      method: 'GET',
      url: '/health/live',
      headers: { origin: 'http://localhost:3000' },
    });
    expect(response.statusCode).toBe(200);
    expect(response.headers['access-control-allow-origin']).toBe('http://localhost:3000');
    expect(response.headers['access-control-allow-credentials']).toBe('true');
  });

  it('allows configured admin origin', async () => {
    const response = await bundle.app.inject({
      method: 'GET',
      url: '/health/live',
      headers: { origin: 'http://localhost:3002' },
    });
    expect(response.headers['access-control-allow-origin']).toBe('http://localhost:3002');
  });

  it('does not grant permission to untrusted origins', async () => {
    const response = await bundle.app.inject({
      method: 'GET',
      url: '/health/live',
      headers: { origin: 'https://evil.example' },
    });
    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });
});
