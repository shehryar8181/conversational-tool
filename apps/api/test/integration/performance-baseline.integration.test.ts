import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { AUTH_BASE_PATH, FakeEmailSender } from '@project/auth';
import { ensureMigratedTestDatabase, truncateAllTables, type DatabaseHandle } from '@project/db';

import {
  buildTestApp,
  stubQueue,
  stubRedis,
  type TestAppBundle,
} from '../helpers/build-test-app.js';

const PASSWORD = 'FAKE_PASSWORD_ok12';

function cookieHeader(setCookie: string | string[] | undefined): string {
  const values = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  return values.map((entry) => entry.split(';')[0]).join('; ');
}

function percentile(sortedMs: number[], p: number): number {
  if (sortedMs.length === 0) {
    return 0;
  }
  const index = Math.min(sortedMs.length - 1, Math.max(0, Math.ceil((p / 100) * sortedMs.length) - 1));
  return sortedMs[index]!;
}

function summarize(latenciesMs: number[]): {
  count: number;
  medianMs: number;
  p95Ms: number;
  maxMs: number;
} {
  const sorted = [...latenciesMs].sort((a, b) => a - b);
  return {
    count: sorted.length,
    medianMs: percentile(sorted, 50),
    p95Ms: percentile(sorted, 95),
    maxMs: sorted[sorted.length - 1] ?? 0,
  };
}

/**
 * Bounded local API performance baseline (Phase 8).
 * Uses Fastify inject — measures orchestration + DB/auth path latency, not production network RTT.
 */
describe('API performance baseline (Phase 8)', () => {
  let database: DatabaseHandle;
  let bundle: TestAppBundle | undefined;
  let emailSender: FakeEmailSender;
  let unique = 0;

  beforeAll(async () => {
    const migrated = await ensureMigratedTestDatabase();
    database = migrated.handle;
  }, 120_000);

  beforeEach(async () => {
    if (bundle) {
      await bundle.close();
      bundle = undefined;
    }
    await truncateAllTables(database);
    emailSender = new FakeEmailSender();
    unique += 1;
    bundle = await buildTestApp({
      database,
      redisService: stubRedis(),
      queueService: stubQueue(),
      connectInfrastructure: false,
      emailSender,
      authConfig: {
        emailDeliveryEnabled: true,
        requireEmailVerification: false,
        rateLimitEnabled: false,
      },
    });
  }, 60_000);

  afterAll(async () => {
    if (bundle) {
      await bundle.close();
    }
    await database.close();
  });

  function app(): TestAppBundle {
    if (!bundle) {
      throw new Error('Test app was not initialized');
    }
    return bundle;
  }

  async function registerCookie(email: string): Promise<string> {
    const signup = await app().app.inject({
      method: 'POST',
      url: `${AUTH_BASE_PATH}/sign-up/email`,
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost:3000',
      },
      payload: { email, password: PASSWORD, name: 'Perf User' },
    });
    expect(signup.statusCode).toBe(200);
    return cookieHeader(signup.headers['set-cookie']);
  }

  it('records a low-concurrency health/live baseline under inject', async () => {
    const warm = 5;
    const samples = 40;
    for (let i = 0; i < warm; i += 1) {
      await app().app.inject({ method: 'GET', url: '/health/live' });
    }

    const latencies: number[] = [];
    let failures = 0;
    for (let i = 0; i < samples; i += 1) {
      const started = performance.now();
      const response = await app().app.inject({ method: 'GET', url: '/health/live' });
      latencies.push(performance.now() - started);
      if (response.statusCode !== 200) {
        failures += 1;
      }
    }

    const stats = summarize(latencies);
    // Measurement record for Phase 8 report (inject path — not production network RTT).
    console.info('[phase8-baseline] health/live', JSON.stringify({ ...stats, failures }));
    expect(failures).toBe(0);
    expect(stats.count).toBe(samples);
    // Local inject should stay well under a second; this is a safety bound, not a production SLA.
    expect(stats.p95Ms).toBeLessThan(500);
    expect(stats.medianMs).toBeLessThan(200);
  });

  it('serves concurrent authenticated entitlement reads without elevated error rates', async () => {
    const cookie = await registerCookie(`perf.ent.${unique}@example.com`);
    const concurrency = 20;
    const started = performance.now();
    const results = await Promise.all(
      Array.from({ length: concurrency }, async () => {
        const requestStarted = performance.now();
        const response = await app().app.inject({
          method: 'GET',
          url: '/api/v1/me/entitlements',
          headers: { cookie, origin: 'http://localhost:3000' },
        });
        return {
          status: response.statusCode,
          latencyMs: performance.now() - requestStarted,
          policyKey: (response.json() as { data?: { policyKey?: string } }).data?.policyKey,
        };
      }),
    );
    const wallMs = performance.now() - started;
    const ok = results.filter((item) => item.status === 200 && item.policyKey === 'default');
    const stats = summarize(results.map((item) => item.latencyMs));
    console.info(
      '[phase8-baseline] entitlements concurrency',
      JSON.stringify({ concurrency, wallMs: Math.round(wallMs), ...stats, ok: ok.length }),
    );

    expect(ok).toHaveLength(concurrency);
    expect(wallMs).toBeLessThan(15_000);
    expect(stats.p95Ms).toBeLessThan(5_000);
  });

  it('rejects oversized bodies early without consuming unbounded work', async () => {
    const limit = app().config.bodyLimitBytes;
    const oversized = 'x'.repeat(limit + 64);
    const started = performance.now();
    const response = await app().app.inject({
      method: 'POST',
      url: '/internal/system/ping',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({ message: oversized }),
    });
    const elapsed = performance.now() - started;

    expect(response.statusCode).toBe(413);
    expect(elapsed).toBeLessThan(2_000);
  });

  it('keeps unauthenticated /me failures cheap under a bounded burst', async () => {
    const burst = 30;
    const results = await Promise.all(
      Array.from({ length: burst }, () => app().app.inject({ method: 'GET', url: '/api/v1/me' })),
    );
    expect(results.every((response) => response.statusCode === 401)).toBe(true);
  });
});
