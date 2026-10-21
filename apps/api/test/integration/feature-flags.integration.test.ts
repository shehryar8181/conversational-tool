import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { AUTH_BASE_PATH, FakeEmailSender } from '@project/auth';
import { ensureMigratedTestDatabase, truncateAllTables, type DatabaseHandle } from '@project/db';
import { parseFeatureFlagOverrides } from '@project/feature-flags';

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

describe('Feature flags (M39)', () => {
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
  }, 60_000);

  afterAll(async () => {
    if (bundle) {
      await bundle.close();
    }
    await database.close();
  });

  async function startApp(featureFlagsOverrides: Record<string, unknown> = {}): Promise<TestAppBundle> {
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
      config: {
        featureFlags: {
          overrides: parseFeatureFlagOverrides(featureFlagsOverrides),
        },
      },
    });
    return bundle;
  }

  async function authCookie(app: TestAppBundle, email: string): Promise<string> {
    const signup = await app.app.inject({
      method: 'POST',
      url: `${AUTH_BASE_PATH}/sign-up/email`,
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost:3000',
      },
      payload: { email, password: PASSWORD, name: 'Flag User' },
    });
    expect(signup.statusCode).toBe(200);
    return cookieHeader(signup.headers['set-cookie']);
  }

  it('returns default-enabled client-visible flags for authenticated users', async () => {
    const app = await startApp();
    const cookie = await authCookie(app, `flags.${unique}@example.com`);
    const response = await app.app.inject({
      method: 'GET',
      url: '/api/v1/me/features',
      headers: { cookie, origin: 'http://localhost:3000' },
    });
    expect(response.statusCode).toBe(200);
    const features = response.json().data.features as Array<{ key: string; enabled: boolean }>;
    expect(features.find((f) => f.key === 'screen_vision')?.enabled).toBe(true);
    expect(features.find((f) => f.key === 'language_barrier')?.enabled).toBe(true);
    expect(features.find((f) => f.key === 'resume_ai_analysis')?.enabled).toBe(true);
  });

  it('rejects unauthenticated feature reads', async () => {
    const app = await startApp();
    const response = await app.app.inject({
      method: 'GET',
      url: '/api/v1/me/features',
    });
    expect(response.statusCode).toBe(401);
  });

  it('does not honor client-supplied feature override query parameters', async () => {
    const app = await startApp({
      screen_vision: { enabled: false },
    });
    const cookie = await authCookie(app, `forge.flags.${unique}@example.com`);
    const response = await app.app.inject({
      method: 'GET',
      url: '/api/v1/me/features?screen_vision=true&enabled=1',
      headers: { cookie, origin: 'http://localhost:3000' },
    });
    expect(response.statusCode).toBe(200);
    const features = response.json().data.features as Array<{ key: string; enabled: boolean }>;
    expect(features.find((f) => f.key === 'screen_vision')?.enabled).toBe(false);
  });

  it('blocks screen vision when the feature flag is disabled before provider work', async () => {
    const app = await startApp({
      screen_vision: { enabled: false },
    });
    const cookie = await authCookie(app, `kill.${unique}@example.com`);
    const response = await app.app.inject({
      method: 'POST',
      url: '/api/v1/me/screen-vision/understand',
      headers: {
        cookie,
        origin: 'http://localhost:3000',
        'content-type': 'application/json',
      },
      payload: {
        requestId: randomUUID(),
        captureId: randomUUID(),
        mimeType: 'image/png',
        width: 8,
        height: 8,
        imageBase64: Buffer.from('not-a-png').toString('base64'),
      },
    });
    expect(response.statusCode).toBe(403);
    expect(response.json().error.code).toBe('FEATURE_DISABLED');
  });

  it('blocks language barrier translate when disabled', async () => {
    const app = await startApp({
      language_barrier: { enabled: false },
    });
    const cookie = await authCookie(app, `lb.${unique}@example.com`);
    const response = await app.app.inject({
      method: 'POST',
      url: '/api/v1/me/language-barrier/translate',
      headers: {
        cookie,
        origin: 'http://localhost:3000',
        'content-type': 'application/json',
      },
      payload: {
        requestId: randomUUID(),
        sourceText: 'Hello',
        targetLanguage: 'es',
      },
    });
    expect(response.statusCode).toBe(403);
    expect(response.json().error.code).toBe('FEATURE_DISABLED');
  });
});
