import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { FakeAnswerEngine, type AnswerEngine, type AnswerGenerationRequest } from '@project/ai';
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

/** Minimal valid 1×1 PNG (non-sensitive synthetic fixture). */
const PNG_1X1_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

function cookieHeader(setCookie: string | string[] | undefined): string {
  const values = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  return values.map((entry) => entry.split(';')[0]).join('; ');
}

describe('Screen vision HTTP integration (M56)', () => {
  let database: DatabaseHandle;
  let bundle: TestAppBundle | undefined;
  let emailSender: FakeEmailSender;
  let unique = 0;
  let answerEngine: FakeAnswerEngine;
  let generateCalls = 0;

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
    answerEngine = new FakeAnswerEngine();
    generateCalls = 0;
    unique += 1;

    const countingEngine: AnswerEngine = {
      generate: async (request: AnswerGenerationRequest) => {
        generateCalls += 1;
        return answerEngine.generate(request);
      },
    };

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
      screenVisionAnswerEngineFactory: () => countingEngine,
      config: {
        assistance: {
          enabled: true,
          openaiApiKey: null,
        },
      },
    });
  }, 60_000);

  afterAll(async () => {
    if (bundle) {
      await bundle.close();
    }
    await database.close().catch(() => undefined);
  });

  async function authCookie(email: string): Promise<string> {
    const signup = await bundle!.app.inject({
      method: 'POST',
      url: `${AUTH_BASE_PATH}/sign-up/email`,
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost:3000',
      },
      payload: { email, password: PASSWORD, name: 'Vision User' },
    });
    expect(signup.statusCode).toBe(200);
    return cookieHeader(signup.headers['set-cookie']);
  }

  function visionPayload(overrides: Record<string, unknown> = {}) {
    return {
      requestId: randomUUID(),
      captureId: randomUUID(),
      mimeType: 'image/png',
      width: 1,
      height: 1,
      imageBase64: PNG_1X1_BASE64,
      instruction: 'Describe the visible UI briefly.',
      purpose: 'understand',
      ...overrides,
    };
  }

  it('rejects unauthenticated screen-vision requests', async () => {
    const response = await bundle!.app.inject({
      method: 'POST',
      url: '/api/v1/me/screen-vision/understand',
      headers: { 'content-type': 'application/json', origin: 'http://localhost:3000' },
      payload: visionPayload(),
    });
    expect(response.statusCode).toBe(401);
    expect(generateCalls).toBe(0);
  });

  it('analyzes a synthetic PNG through auth → route → injected answer engine', async () => {
    const cookie = await authCookie(`vision.${unique}@example.com`);
    const payload = visionPayload({ purpose: 'understand' });
    const response = await bundle!.app.inject({
      method: 'POST',
      url: '/api/v1/me/screen-vision/understand',
      headers: {
        'content-type': 'application/json',
        cookie,
        origin: 'http://localhost:3000',
      },
      payload,
    });
    expect(response.statusCode).toBe(200);
    const body = response.json() as {
      data: {
        requestId: string;
        captureId: string;
        answerId: string;
        answerText: string;
        requiresPersonalization: boolean;
      };
    };
    expect(body.data.requestId).toBe(payload.requestId);
    expect(body.data.captureId).toBe(payload.captureId);
    expect(body.data.answerId).toBeTruthy();
    expect(body.data.answerText.length).toBeGreaterThan(0);
    expect(generateCalls).toBe(1);
    expect(answerEngine.lastRequest?.screenTask).toBe('understand');
    expect(answerEngine.lastRequest?.screenImage?.captureId).toBe(payload.captureId);
    expect(answerEngine.lastRequest?.screenImage?.bytes.byteLength).toBeGreaterThan(0);
  });

  it('routes coding purpose into screen coding policy on the answer engine', async () => {
    const cookie = await authCookie(`vision-coding.${unique}@example.com`);
    const response = await bundle!.app.inject({
      method: 'POST',
      url: '/api/v1/me/screen-vision/understand',
      headers: {
        'content-type': 'application/json',
        cookie,
        origin: 'http://localhost:3000',
      },
      payload: visionPayload({ purpose: 'coding', instruction: 'Explain the visible code.' }),
    });
    expect(response.statusCode).toBe(200);
    expect(answerEngine.lastRequest?.screenTask).toBe('coding');
    expect(answerEngine.lastRequest?.conversationMode).toBe('coding');
  });

  it('coalesces identical requestId retries into a single engine call (M54)', async () => {
    const cookie = await authCookie(`vision-coal.${unique}@example.com`);
    const payload = visionPayload();
    const [first, second] = await Promise.all([
      bundle!.app.inject({
        method: 'POST',
        url: '/api/v1/me/screen-vision/understand',
        headers: {
          'content-type': 'application/json',
          cookie,
          origin: 'http://localhost:3000',
        },
        payload,
      }),
      bundle!.app.inject({
        method: 'POST',
        url: '/api/v1/me/screen-vision/understand',
        headers: {
          'content-type': 'application/json',
          cookie,
          origin: 'http://localhost:3000',
        },
        payload,
      }),
    ]);
    expect(first.statusCode).toBe(200);
    expect(second.statusCode).toBe(200);
    expect(first.json().data.answerId).toBe(second.json().data.answerId);
    expect(generateCalls).toBe(1);
  });

  it('blocks screen-vision when the feature flag is disabled', async () => {
    await bundle!.close();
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
      screenVisionAnswerEngineFactory: () => answerEngine,
      config: {
        featureFlags: {
          overrides: parseFeatureFlagOverrides({ screen_vision: { enabled: false } }),
        },
        assistance: {
          enabled: true,
          openaiApiKey: null,
        },
      },
    });
    const cookie = await authCookie(`vision-flag.${unique}@example.com`);
    const response = await bundle.app.inject({
      method: 'POST',
      url: '/api/v1/me/screen-vision/understand',
      headers: {
        'content-type': 'application/json',
        cookie,
        origin: 'http://localhost:3000',
      },
      payload: visionPayload(),
    });
    expect(response.statusCode).toBe(403);
    expect(generateCalls).toBe(0);
  });
});
