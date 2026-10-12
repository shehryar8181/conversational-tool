import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { buildTestApp, type TestAppBundle } from '../helpers/build-test-app.js';

describe('API HTTP foundation', () => {
  let bundle: TestAppBundle;

  beforeAll(async () => {
    bundle = await buildTestApp({ docsEnabled: true });
  }, 60_000);

  afterAll(async () => {
    await bundle.close();
  });

  it('returns standard NOT_FOUND for unknown routes', async () => {
    const response = await bundle.app.inject({ method: 'GET', url: '/does-not-exist' });
    expect(response.statusCode).toBe(404);
    const body = response.json();
    expect(body.error.code).toBe('NOT_FOUND');
    expect(body.error.requestId).toBeTruthy();
    expect(response.headers['x-request-id']).toBeTruthy();
  });

  it('accepts a validated caller-provided request id', async () => {
    const response = await bundle.app.inject({
      method: 'GET',
      url: '/health/live',
      headers: { 'x-request-id': 'client-req-123' },
    });
    expect(response.headers['x-request-id']).toBe('client-req-123');
    expect(response.json()).toMatchObject({ status: 'ok' });
  });

  it('returns BAD_REQUEST for malformed JSON', async () => {
    const response = await bundle.app.inject({
      method: 'POST',
      url: '/internal/system/ping',
      headers: { 'content-type': 'application/json' },
      payload: '{not-json',
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe('BAD_REQUEST');
  });

  it('returns VALIDATION_ERROR for invalid bodies', async () => {
    const response = await bundle.app.inject({
      method: 'POST',
      url: '/internal/system/ping',
      payload: { message: '' },
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe('VALIDATION_ERROR');
  });

  it('returns PAYLOAD_TOO_LARGE for oversized bodies', async () => {
    const oversized = 'x'.repeat(bundle.config.bodyLimitBytes + 10);
    const response = await bundle.app.inject({
      method: 'POST',
      url: '/internal/system/ping',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({ message: oversized }),
    });
    expect(response.statusCode).toBe(413);
    expect(response.json().error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('sanitizes unexpected errors without leaking secrets', async () => {
    const isolated = await buildTestApp({ docsEnabled: false });
    try {
      await isolated.app.register(async (instance) => {
        instance.get('/__test/boom', async () => {
          throw new Error('boom FAKE_DATABASE_PASSWORD FAKE_REDIS_PASSWORD FAKE_API_SECRET');
        });
      });

      const response = await isolated.app.inject({ method: 'GET', url: '/__test/boom' });
      expect(response.statusCode).toBe(500);
      const body = JSON.stringify(response.json());
      expect(response.json().error.code).toBe('INTERNAL_ERROR');
      expect(body).not.toMatch(/FAKE_DATABASE_PASSWORD|FAKE_REDIS_PASSWORD|FAKE_API_SECRET|stack/i);
    } finally {
      await isolated.close();
    }
  });

  it('exposes OpenAPI JSON reflecting registered routes', async () => {
    const response = await bundle.app.inject({ method: 'GET', url: '/documentation/json' });
    expect(response.statusCode).toBe(200);
    const spec = response.json() as {
      info: { title: string; version: string };
      paths: Record<string, unknown>;
    };
    expect(spec.info.title).toContain('Conversational Tool API');
    expect(spec.info.version).toBeTruthy();
    expect(spec.paths['/health']).toBeTruthy();
    expect(spec.paths['/health/live']).toBeTruthy();
    expect(spec.paths['/health/ready']).toBeTruthy();
    // Word boundaries avoid false positives on words like "security".
    expect(JSON.stringify(spec)).not.toMatch(/\b(DATABASE_URL|REDIS_URL|password|secret)\b/i);
  });

  it('serves documentation UI when enabled', async () => {
    const response = await bundle.app.inject({ method: 'GET', url: '/documentation' });
    expect(response.statusCode).toBe(200);
  });

  it('registers versioned API v1 root', async () => {
    const response = await bundle.app.inject({ method: 'GET', url: '/api/v1' });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      data: { version: 'v1', status: 'ready' },
    });
  });

  it('shuts down without throwing', async () => {
    await expect(bundle.app.close()).resolves.toBeUndefined();
    // Rebuild for afterAll close safety
    bundle = await buildTestApp({ docsEnabled: true });
  });
});

describe('API production documentation behavior', () => {
  it('disables swagger UI by default in production', async () => {
    const bundle = await buildTestApp({
      environment: 'production',
      docsEnabled: false,
    });

    try {
      const ui = await bundle.app.inject({ method: 'GET', url: '/documentation' });
      expect(ui.statusCode).toBe(404);
      expect(ui.json().error.code).toBe('NOT_FOUND');

      const json = await bundle.app.inject({ method: 'GET', url: '/documentation/json' });
      expect(json.statusCode).toBe(404);
      expect(json.json().error.code).toBe('NOT_FOUND');

      const internal = await bundle.app.inject({
        method: 'POST',
        url: '/internal/system/ping',
        payload: { message: 'nope' },
      });
      expect(internal.statusCode).toBe(404);
    } finally {
      await bundle.close();
    }
  }, 60_000);

  it('does not expose stack traces for unexpected errors in production', async () => {
    const prodBundle = await buildTestApp({
      environment: 'production',
      docsEnabled: false,
    });

    try {
      await prodBundle.app.register(async (instance) => {
        instance.get('/__test/prod-throw', async () => {
          throw new Error('stack FAKE_DATABASE_PASSWORD should not leak');
        });
      });

      const response = await prodBundle.app.inject({ method: 'GET', url: '/__test/prod-throw' });
      expect(response.statusCode).toBe(500);
      const body = JSON.stringify(response.json());
      expect(response.json().error.message).toBe('An unexpected error occurred.');
      expect(body).not.toMatch(/FAKE_DATABASE_PASSWORD|stack|at /i);
    } finally {
      await prodBundle.close();
    }
  }, 60_000);
});
