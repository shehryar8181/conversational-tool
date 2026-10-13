import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import {
  FakeTranslationEngine,
  type TranslationEngine,
  type TranslationRequest,
} from '@project/ai';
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

describe('Language barrier HTTP integration (M56)', () => {
  let database: DatabaseHandle;
  let bundle: TestAppBundle | undefined;
  let emailSender: FakeEmailSender;
  let unique = 0;
  let translationEngine: FakeTranslationEngine;
  let translateCalls = 0;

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
    translationEngine = new FakeTranslationEngine();
    translateCalls = 0;
    unique += 1;

    const countingEngine: TranslationEngine = {
      translate: async (request: TranslationRequest) => {
        translateCalls += 1;
        return translationEngine.translate(request);
      },
      suggestReply: async (request) => translationEngine.suggestReply(request),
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
      languageBarrierTranslationEngineFactory: () => countingEngine,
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
      payload: { email, password: PASSWORD, name: 'LB User' },
    });
    expect(signup.statusCode).toBe(200);
    return cookieHeader(signup.headers['set-cookie']);
  }

  it('rejects unauthenticated translate requests', async () => {
    const response = await bundle!.app.inject({
      method: 'POST',
      url: '/api/v1/me/language-barrier/translate',
      headers: { 'content-type': 'application/json', origin: 'http://localhost:3000' },
      payload: {
        requestId: randomUUID(),
        sourceText: 'Hello',
        targetLanguage: 'es',
      },
    });
    expect(response.statusCode).toBe(401);
    expect(translateCalls).toBe(0);
  });

  it('translates through auth → route → injected translation engine', async () => {
    const cookie = await authCookie(`lb.${unique}@example.com`);
    const requestId = randomUUID();
    const response = await bundle!.app.inject({
      method: 'POST',
      url: '/api/v1/me/language-barrier/translate',
      headers: {
        'content-type': 'application/json',
        cookie,
        origin: 'http://localhost:3000',
      },
      payload: {
        requestId,
        sourceText: 'Good morning',
        sourceLanguage: 'en',
        targetLanguage: 'fr',
      },
    });
    expect(response.statusCode).toBe(200);
    const body = response.json() as {
      data: {
        requestId: string;
        translatedText: string;
        targetLanguage: string;
        status: string;
      };
    };
    expect(body.data.requestId).toBe(requestId);
    expect(body.data.targetLanguage).toBe('fr');
    expect(body.data.translatedText).toContain('Good morning');
    expect(body.data.status).toBe('completed');
    expect(translateCalls).toBe(1);
    expect(translationEngine.lastTranslateRequest?.targetLanguage).toBe('fr');
  });

  it('suggests a reply through the same injected engine boundary', async () => {
    const cookie = await authCookie(`lb-reply.${unique}@example.com`);
    const requestId = randomUUID();
    const response = await bundle!.app.inject({
      method: 'POST',
      url: '/api/v1/me/language-barrier/suggest-reply',
      headers: {
        'content-type': 'application/json',
        cookie,
        origin: 'http://localhost:3000',
      },
      payload: {
        requestId,
        originalUtterance: '¿Cómo está?',
        translatedUtterance: 'How are you?',
        userInstruction: 'Reply politely',
        replyLanguage: 'es',
        explanationLanguage: 'en',
      },
    });
    expect(response.statusCode).toBe(200);
    const body = response.json() as {
      data: { requestId: string; replyText: string; replyLanguage: string; status: string };
    };
    expect(body.data.requestId).toBe(requestId);
    expect(body.data.replyLanguage).toBe('es');
    expect(body.data.replyText.length).toBeGreaterThan(0);
    expect(body.data.status).toBe('completed');
    expect(translationEngine.lastSuggestRequest?.replyLanguage).toBe('es');
  });

  it('coalesces identical translate requestId retries into one engine call (M54)', async () => {
    const cookie = await authCookie(`lb-coal.${unique}@example.com`);
    const payload = {
      requestId: randomUUID(),
      sourceText: 'Thank you',
      targetLanguage: 'de',
    };
    const [first, second] = await Promise.all([
      bundle!.app.inject({
        method: 'POST',
        url: '/api/v1/me/language-barrier/translate',
        headers: {
          'content-type': 'application/json',
          cookie,
          origin: 'http://localhost:3000',
        },
        payload,
      }),
      bundle!.app.inject({
        method: 'POST',
        url: '/api/v1/me/language-barrier/translate',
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
    expect(first.json().data.translationId).toBe(second.json().data.translationId);
    expect(translateCalls).toBe(1);
  });

  it('blocks language-barrier when the feature flag is disabled', async () => {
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
      languageBarrierTranslationEngineFactory: () => translationEngine,
      config: {
        featureFlags: {
          overrides: parseFeatureFlagOverrides({ language_barrier: { enabled: false } }),
        },
        assistance: {
          enabled: true,
          openaiApiKey: null,
        },
      },
    });
    const cookie = await authCookie(`lb-flag.${unique}@example.com`);
    const response = await bundle.app.inject({
      method: 'POST',
      url: '/api/v1/me/language-barrier/translate',
      headers: {
        'content-type': 'application/json',
        cookie,
        origin: 'http://localhost:3000',
      },
      payload: {
        requestId: randomUUID(),
        sourceText: 'Hello',
        targetLanguage: 'es',
      },
    });
    expect(response.statusCode).toBe(403);
    expect(translateCalls).toBe(0);
  });
});
