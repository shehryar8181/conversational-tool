import { afterEach, describe, expect, it } from 'vitest';

import { createErrorReporter, resetSharedMetricsForTests } from '@project/telemetry';

import { buildTestApp, stubQueue, stubRedis } from '../helpers/build-test-app.js';

describe('API observability (M51)', () => {
  afterEach(() => {
    resetSharedMetricsForTests();
  });

  it('captures unexpected 500s without exposing stacks or secrets to clients', async () => {
    const reporter = createErrorReporter({ serviceName: 'api', environment: 'test' });
    const bundle = await buildTestApp({
      connectInfrastructure: false,
      queueService: stubQueue(),
      redisService: stubRedis(),
    });

    bundle.app.appContext.errorReporter = reporter;

    bundle.app.get('/__test/boom', async () => {
      throw new Error('secret-token-should-not-leak-sk-abcdefghijklmnopqrstuvwxyz');
    });

    const response = await bundle.app.inject({ method: 'GET', url: '/__test/boom' });
    expect(response.statusCode).toBe(500);
    const body = response.json() as { error: { message: string; requestId?: string } };
    expect(body.error.message).not.toMatch(/sk-/i);
    expect(body.error.requestId).toBeTruthy();

    const events = reporter.getBufferedEvents();
    expect(events.length).toBeGreaterThanOrEqual(1);
    expect(events[0]?.message).not.toMatch(/sk-abcdefghijklmnopqrstuvwxyz/);

    await bundle.close();
  });

  it('records bounded HTTP metrics on successful health liveness', async () => {
    const bundle = await buildTestApp({
      connectInfrastructure: false,
      queueService: stubQueue(),
      redisService: stubRedis(),
    });

    const response = await bundle.app.inject({ method: 'GET', url: '/health/live' });
    expect(response.statusCode).toBe(200);
    const snap = bundle.app.appContext.metrics.snapshot();
    expect(snap.counters.some((c) => c.name === 'http.requests')).toBe(true);

    await bundle.close();
  });
});
