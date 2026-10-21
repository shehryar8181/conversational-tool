/**
 * Phase 3 adversarial authorization: cross-account IDOR, admin least-privilege,
 * cookie CSRF on non-auth mutations, and mass-assignment resistance.
 */
import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';

import { AUTH_BASE_PATH, FakeEmailSender } from '@project/auth';
import {
  AdminUsersRepository,
  PrivacyRequestsRepository,
  createId,
  ensureMigratedTestDatabase,
  truncateAllTables,
  users,
  type DatabaseHandle,
} from '@project/db';

import {
  buildTestApp,
  stubQueue,
  stubRedis,
  type TestAppBundle,
} from '../helpers/build-test-app.js';

const PASSWORD = 'FAKE_PASSWORD_ok12';
const WEB_ORIGIN = 'http://localhost:3000';
const ADMIN_ORIGIN = 'http://localhost:3002';

function cookieHeader(setCookie: string | string[] | undefined): string {
  const values = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  return values.map((entry) => entry.split(';')[0]).join('; ');
}

describe('Adversarial authorization (Phase 3)', () => {
  let database: DatabaseHandle;
  let bundle: TestAppBundle | undefined;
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
    unique += 1;
    bundle = await buildTestApp({
      database,
      redisService: stubRedis(),
      queueService: stubQueue(),
      connectInfrastructure: false,
      emailSender: new FakeEmailSender(),
      authConfig: {
        requireEmailVerification: false,
        emailDeliveryEnabled: true,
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
      throw new Error('Test app was not initialized.');
    }
    return bundle;
  }

  function emailFor(label: string): string {
    return `${label}.${unique}@example.com`;
  }

  async function register(email: string, origin = WEB_ORIGIN): Promise<string> {
    const signup = await app().app.inject({
      method: 'POST',
      url: `${AUTH_BASE_PATH}/sign-up/email`,
      headers: {
        'content-type': 'application/json',
        origin,
      },
      payload: { email, password: PASSWORD, name: 'Phase3 User' },
    });
    expect(signup.statusCode).toBe(200);
    return cookieHeader(signup.headers['set-cookie']);
  }

  async function userIdFor(email: string): Promise<string> {
    const [row] = await database.db.select().from(users).where(eq(users.email, email)).limit(1);
    expect(row).toBeTruthy();
    return row!.id;
  }

  async function grantRole(
    email: string,
    role: 'SUPER_ADMIN' | 'ADMIN' | 'SUPPORT' | 'ANALYST',
  ): Promise<void> {
    const userId = await userIdFor(email);
    await database.db.update(users).set({ emailVerified: true }).where(eq(users.id, userId));
    await new AdminUsersRepository(database.db).create({
      userId,
      role,
      status: 'ACTIVE',
    });
  }

  it('blocks cross-account conversation mutations and verifies owner data intact', async () => {
    const ownerEmail = emailFor('conv-owner');
    const otherEmail = emailFor('conv-other');
    const ownerCookie = await register(ownerEmail);
    const otherCookie = await register(otherEmail);
    const sessionId = createId();

    const turn = await app().app.inject({
      method: 'POST',
      url: `/api/v1/me/conversation-history/${sessionId}/turns`,
      headers: {
        cookie: ownerCookie,
        origin: WEB_ORIGIN,
        'content-type': 'application/json',
      },
      payload: {
        requestId: createId(),
        questionText: 'Owner-only question',
        answerText: 'Owner-only answer',
      },
    });
    expect(turn.statusCode).toBe(200);

    const foreignTurn = await app().app.inject({
      method: 'POST',
      url: `/api/v1/me/conversation-history/${sessionId}/turns`,
      headers: {
        cookie: otherCookie,
        origin: WEB_ORIGIN,
        'content-type': 'application/json',
      },
      payload: {
        requestId: createId(),
        questionText: 'Intruder turn',
        answerText: 'Should not attach',
      },
    });
    // Owner-scoped ensureSession: foreign reuse of the session id must not attach turns.
    expect(foreignTurn.statusCode).toBe(404);
    expect(foreignTurn.body).not.toContain('Owner-only');

    const foreignDelete = await app().app.inject({
      method: 'DELETE',
      url: `/api/v1/me/conversation-history/${sessionId}`,
      headers: { cookie: otherCookie, origin: WEB_ORIGIN },
    });
    expect([403, 404]).toContain(foreignDelete.statusCode);

    const stillOwned = await app().app.inject({
      method: 'GET',
      url: `/api/v1/me/conversation-history/${sessionId}`,
      headers: { cookie: ownerCookie, origin: WEB_ORIGIN },
    });
    expect(stillOwned.statusCode).toBe(200);
    expect(stillOwned.json().data.session.turns).toHaveLength(1);
    expect(stillOwned.json().data.session.turns[0].questionText).toBe('Owner-only question');
  });

  it('blocks cross-account resume discard and leaves owner import intact', async () => {
    const ownerCookie = await register(emailFor('resume-owner'));
    const otherCookie = await register(emailFor('resume-other'));

    const upload = await app().app.inject({
      method: 'POST',
      url: '/api/v1/me/resume-imports',
      headers: {
        cookie: ownerCookie,
        origin: WEB_ORIGIN,
        'content-type': 'application/json',
      },
      payload: {
        filename: 'resume.txt',
        contentBase64: Buffer.from('Owner resume content for isolation').toString('base64'),
      },
    });
    expect(upload.statusCode).toBe(200);
    const importId = upload.json().data.id as string;

    const discard = await app().app.inject({
      method: 'DELETE',
      url: `/api/v1/me/resume-imports/${importId}`,
      headers: { cookie: otherCookie, origin: WEB_ORIGIN },
    });
    expect(discard.statusCode).toBe(404);

    const analyze = await app().app.inject({
      method: 'POST',
      url: `/api/v1/me/resume-imports/${importId}/analyze`,
      headers: {
        cookie: otherCookie,
        origin: WEB_ORIGIN,
        'content-type': 'application/json',
      },
      payload: { authorizeProviderAnalysis: true },
    });
    expect([403, 404]).toContain(analyze.statusCode);

    const ownerStill = await app().app.inject({
      method: 'GET',
      url: `/api/v1/me/resume-imports/${importId}`,
      headers: { cookie: ownerCookie, origin: WEB_ORIGIN },
    });
    expect(ownerStill.statusCode).toBe(200);
    expect(ownerStill.json().data.id).toBe(importId);
  });

  it('blocks privacy export download and deletion for another account', async () => {
    const ownerEmail = emailFor('privacy-owner');
    const otherEmail = emailFor('privacy-other');
    const ownerCookie = await register(ownerEmail);
    const otherCookie = await register(otherEmail);
    const ownerId = await userIdFor(ownerEmail);

    const repo = new PrivacyRequestsRepository(database.db);
    const exportRow = await repo.createExportRequest(ownerId);
    await repo.markExportProcessing(exportRow.id);
    const ready = await repo.markExportReady(exportRow.id, {
      artifactJson: JSON.stringify({ schemaVersion: '1', secretMarker: 'owner-only-export' }),
      categoriesJson: { account: 'included' },
    });
    expect(ready?.status).toBe('ready');

    const leak = await app().app.inject({
      method: 'GET',
      url: `/api/v1/me/privacy/export/${exportRow.id}/download`,
      headers: { cookie: otherCookie, origin: WEB_ORIGIN },
    });
    expect(leak.statusCode).toBe(404);
    expect(leak.body).not.toContain('owner-only-export');

    const ownerDownload = await app().app.inject({
      method: 'GET',
      url: `/api/v1/me/privacy/export/${exportRow.id}/download`,
      headers: { cookie: ownerCookie, origin: WEB_ORIGIN },
    });
    expect(ownerDownload.statusCode).toBe(200);
    expect(ownerDownload.body).toContain('owner-only-export');

    const foreignDeletion = await app().app.inject({
      method: 'POST',
      url: '/api/v1/me/privacy/deletion',
      headers: {
        cookie: otherCookie,
        origin: WEB_ORIGIN,
        'content-type': 'application/json',
      },
      payload: {
        confirmPhrase: 'DELETE',
        emailConfirmation: ownerEmail,
      },
    });
    // Other user confirming the owner's email must not delete the owner account.
    expect(foreignDeletion.statusCode).toBe(400);
    expect(foreignDeletion.json().error.code).toBe('VALIDATION_ERROR');

    const ownerStillActive = await app().app.inject({
      method: 'GET',
      url: '/api/v1/me',
      headers: { cookie: ownerCookie, origin: WEB_ORIGIN },
    });
    expect(ownerStillActive.statusCode).toBe(200);
    expect(ownerStillActive.json().data.email).toBe(ownerEmail);
  });

  it('rejects SUPPORT privilege escalation to users:manage status changes', async () => {
    const supportEmail = emailFor('support');
    const victimEmail = emailFor('victim');
    const supportCookie = await register(supportEmail, ADMIN_ORIGIN);
    await register(victimEmail);
    await grantRole(supportEmail, 'SUPPORT');
    const victimId = await userIdFor(victimEmail);

    const me = await app().app.inject({
      method: 'GET',
      url: '/api/v1/admin/me',
      headers: { cookie: supportCookie, origin: ADMIN_ORIGIN },
    });
    expect(me.statusCode).toBe(200);
    expect(me.json().data.admin.role).toBe('SUPPORT');
    expect(me.json().data.admin.permissions).not.toContain('users:manage');

    const escalate = await app().app.inject({
      method: 'POST',
      url: `/api/v1/admin/users/${victimId}/status`,
      headers: {
        cookie: supportCookie,
        origin: ADMIN_ORIGIN,
        'content-type': 'application/json',
        'x-admin-role': 'SUPER_ADMIN',
      },
      payload: { status: 'DISABLED', revokeSessions: true },
    });
    expect(escalate.statusCode).toBe(403);
    expect(escalate.json().error.code).toBe('FORBIDDEN');

    const victimProfile = await app().app.inject({
      method: 'GET',
      url: '/api/v1/admin/users',
      headers: { cookie: supportCookie, origin: ADMIN_ORIGIN },
    });
    // SUPPORT retains users:read
    expect(victimProfile.statusCode).toBe(200);
    const [victim] = await database.db
      .select()
      .from(users)
      .where(eq(users.id, victimId))
      .limit(1);
    expect(victim?.status).toBe('ACTIVE');
  });

  it('rejects cookie-authenticated mutations from untrusted origins', async () => {
    const cookie = await register(emailFor('csrf'));
    const before = await app().app.inject({
      method: 'GET',
      url: '/api/v1/me',
      headers: { cookie, origin: WEB_ORIGIN },
    });
    const originalName = before.json().data.displayName as string | null;

    const forged = await app().app.inject({
      method: 'PATCH',
      url: '/api/v1/me',
      headers: {
        cookie,
        origin: 'https://evil.example',
        'content-type': 'application/json',
      },
      payload: { displayName: 'Hijacked Name' },
    });
    expect(forged.statusCode).toBe(403);
    expect(forged.json().error.code).toBe('FORBIDDEN');

    const after = await app().app.inject({
      method: 'GET',
      url: '/api/v1/me',
      headers: { cookie, origin: WEB_ORIGIN },
    });
    expect(after.statusCode).toBe(200);
    expect(after.json().data.displayName).toBe(originalName);
  });

  it('strips mass-assignment of privileged account fields', async () => {
    const cookie = await register(emailFor('mass'));
    const response = await app().app.inject({
      method: 'PATCH',
      url: '/api/v1/me',
      headers: {
        cookie,
        origin: WEB_ORIGIN,
        'content-type': 'application/json',
      },
      payload: {
        displayName: 'Safe Name',
        userId: '00000000-0000-4000-8000-000000000099',
        role: 'SUPER_ADMIN',
        isAdmin: true,
        status: 'DISABLED',
        emailVerified: true,
      },
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe('VALIDATION_ERROR');

    const me = await app().app.inject({
      method: 'GET',
      url: '/api/v1/me',
      headers: { cookie, origin: WEB_ORIGIN },
    });
    expect(me.statusCode).toBe(200);
    expect(me.json().data.displayName).not.toBe('Safe Name');
    expect(me.json().data.id).not.toBe('00000000-0000-4000-8000-000000000099');
  });

  it('rejects ANALYST privilege escalation to devices:revoke', async () => {
    const analystEmail = emailFor('analyst');
    const targetEmail = emailFor('device-target');
    const analystCookie = await register(analystEmail, ADMIN_ORIGIN);
    const targetCookie = await register(targetEmail);
    await grantRole(analystEmail, 'ANALYST');
    const targetId = await userIdFor(targetEmail);

    const device = await app().app.inject({
      method: 'POST',
      url: '/api/v1/devices',
      headers: {
        cookie: targetCookie,
        origin: WEB_ORIGIN,
        'content-type': 'application/json',
      },
      payload: {
        clientInstanceId: randomUUID(),
        name: 'Target Device',
        platform: 'WINDOWS',
        appVersion: '1.0.0',
      },
    });
    expect(device.statusCode).toBe(200);
    const deviceId = device.json().data.id as string;

    const revoke = await app().app.inject({
      method: 'POST',
      url: `/api/v1/admin/users/${targetId}/devices/${deviceId}/revoke`,
      headers: {
        cookie: analystCookie,
        origin: ADMIN_ORIGIN,
        'x-admin-role': 'SUPER_ADMIN',
      },
    });
    expect(revoke.statusCode).toBe(403);

    const stillListed = await app().app.inject({
      method: 'GET',
      url: '/api/v1/devices',
      headers: { cookie: targetCookie, origin: WEB_ORIGIN },
    });
    expect(stillListed.statusCode).toBe(200);
    const ids = (stillListed.json().data.devices as Array<{ id: string }>).map((d) => d.id);
    expect(ids).toContain(deviceId);
  });
});
