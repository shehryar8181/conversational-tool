import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { AUTH_BASE_PATH, FakeEmailSender } from '@project/auth';
import {
  AdminUsersRepository,
  ensureMigratedTestDatabase,
  truncateAllTables,
  type DatabaseHandle,
} from '@project/db';
import { getDefaultPromptContent, promptRuntime } from '@project/prompts';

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

describe('Prompt management (M40)', () => {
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
    promptRuntime.clear();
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
      throw new Error('Test app missing');
    }
    return bundle;
  }

  async function adminCookie(): Promise<string> {
    const email = `prompt.admin.${unique}@example.com`;
    const signup = await app().app.inject({
      method: 'POST',
      url: `${AUTH_BASE_PATH}/sign-up/email`,
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost:3000',
      },
      payload: { email, password: PASSWORD, name: 'Prompt Admin' },
    });
    expect(signup.statusCode).toBe(200);
    const body = signup.json() as { user?: { id?: string } };
    const userId = body.user?.id as string;
    const admins = new AdminUsersRepository(app().app.appContext.database.db);
    await admins.create({ userId, role: 'ADMIN', status: 'ACTIVE' });
    return cookieHeader(signup.headers['set-cookie']);
  }

  it('rejects unauthenticated prompt catalog access', async () => {
    const response = await app().app.inject({
      method: 'GET',
      url: '/api/v1/admin/prompts',
    });
    expect(response.statusCode).toBe(401);
  });

  it('lists registered prompts with default active source', async () => {
    const cookie = await adminCookie();
    const response = await app().app.inject({
      method: 'GET',
      url: '/api/v1/admin/prompts',
      headers: { cookie, origin: 'http://localhost:3000' },
    });
    expect(response.statusCode).toBe(200);
    const prompts = response.json().data.prompts as Array<{ key: string; source: string }>;
    expect(prompts.some((p) => p.key === 'detection.system' && p.source === 'default')).toBe(true);
  });

  it('publishes a draft override and restores the default', async () => {
    const cookie = await adminCookie();
    const content = `${getDefaultPromptContent('detection.system')}\n\nPublished override marker.`;
    const draftResponse = await app().app.inject({
      method: 'PUT',
      url: '/api/v1/admin/prompts/detection.system/draft',
      headers: {
        cookie,
        origin: 'http://localhost:3000',
        'content-type': 'application/json',
      },
      payload: { content },
    });
    expect(draftResponse.statusCode).toBe(200);
    const draftId = draftResponse.json().data.draft.id as string;
    // Draft must not change runtime resolution before explicit publish.
    expect(promptRuntime.resolve('detection.system').source).toBe('default');
    expect(promptRuntime.resolve('detection.system').content).not.toContain(
      'Published override marker',
    );

    const publish = await app().app.inject({
      method: 'POST',
      url: `/api/v1/admin/prompts/versions/${draftId}/publish`,
      headers: { cookie, origin: 'http://localhost:3000' },
    });
    expect(publish.statusCode).toBe(200);
    expect(promptRuntime.resolve('detection.system').source).toBe('override');
    expect(promptRuntime.resolve('detection.system').content).toContain('Published override marker');

    const restore = await app().app.inject({
      method: 'POST',
      url: '/api/v1/admin/prompts/detection.system/restore-default',
      headers: { cookie, origin: 'http://localhost:3000' },
    });
    expect(restore.statusCode).toBe(200);
    expect(promptRuntime.resolve('detection.system').source).toBe('default');
  });

  it('rejects invalid draft templates before publish', async () => {
    const cookie = await adminCookie();
    const response = await app().app.inject({
      method: 'PUT',
      url: '/api/v1/admin/prompts/detection.system/draft',
      headers: {
        cookie,
        origin: 'http://localhost:3000',
        'content-type': 'application/json',
      },
      payload: { content: 'Too short with {{unknown}}' },
    });
    expect(response.statusCode).toBe(400);
  });

  it('rejects oversized answer.system drafts that would break provider instruction bounds', async () => {
    const cookie = await adminCookie();
    const response = await app().app.inject({
      method: 'PUT',
      url: '/api/v1/admin/prompts/answer.system/draft',
      headers: {
        cookie,
        origin: 'http://localhost:3000',
        'content-type': 'application/json',
      },
      payload: { content: 'a'.repeat(8_001) },
    });
    expect(response.statusCode).toBe(400);
    expect(promptRuntime.resolve('answer.system').source).toBe('default');
  });

  it('keeps detection and answer prompts as separate resolved keys', async () => {
    const cookie = await adminCookie();
    const detectionDraft = `${getDefaultPromptContent('detection.system')}\n\nDETECTION_ONLY_MARKER`;
    const draftResponse = await app().app.inject({
      method: 'PUT',
      url: '/api/v1/admin/prompts/detection.system/draft',
      headers: {
        cookie,
        origin: 'http://localhost:3000',
        'content-type': 'application/json',
      },
      payload: { content: detectionDraft },
    });
    expect(draftResponse.statusCode).toBe(200);
    const draftId = draftResponse.json().data.draft.id as string;
    const publish = await app().app.inject({
      method: 'POST',
      url: `/api/v1/admin/prompts/versions/${draftId}/publish`,
      headers: { cookie, origin: 'http://localhost:3000' },
    });
    expect(publish.statusCode).toBe(200);
    expect(promptRuntime.resolve('detection.system').content).toContain('DETECTION_ONLY_MARKER');
    expect(promptRuntime.resolve('answer.system').content).not.toContain('DETECTION_ONLY_MARKER');
    expect(promptRuntime.resolve('answer.system').source).toBe('default');
  });
});
