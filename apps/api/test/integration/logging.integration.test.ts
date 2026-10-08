import { afterAll, describe, expect, it } from 'vitest';

import { buildTestApp, type TestAppBundle } from '../helpers/build-test-app.js';

describe('API request logging defaults', () => {
  let bundle: TestAppBundle;

  afterAll(async () => {
    if (bundle) {
      await bundle.close();
    }
  });

  it('accepts sensitive headers without reflecting them in the response', async () => {
    bundle = await buildTestApp();
    const response = await bundle.app.inject({
      method: 'GET',
      url: '/health/live',
      headers: {
        authorization: 'Bearer FAKE_API_SECRET',
        cookie: 'session=FAKE_API_SECRET',
      },
    });

    expect(response.statusCode).toBe(200);
    expect(response.headers['x-request-id']).toBeTruthy();
    expect(JSON.stringify(response.json())).not.toMatch(/FAKE_API_SECRET|Bearer/);
    expect(response.body).not.toMatch(/FAKE_API_SECRET/);
  }, 30_000);
});
