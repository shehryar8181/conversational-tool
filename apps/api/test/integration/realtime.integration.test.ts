import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';

import { AUTH_BASE_PATH, FakeEmailSender } from '@project/auth';
import { ensureMigratedTestDatabase, truncateAllTables, type DatabaseHandle } from '@project/db';
import {
  REALTIME_PROTOCOL_VERSION,
  createConnectionPingMessage,
  parseServerToClientMessage,
  serializeRealtimeMessage,
} from '@project/realtime';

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

function waitForOpen(socket: WebSocket): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('WebSocket open timeout')), 10_000);
    socket.once('open', () => {
      clearTimeout(timer);
      resolve();
    });
    socket.once('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
}

function waitForMessage(socket: WebSocket): Promise<string> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('WebSocket message timeout')), 10_000);
    socket.once('message', (data) => {
      clearTimeout(timer);
      resolve(typeof data === 'string' ? data : data.toString('utf8'));
    });
    socket.once('close', () => {
      clearTimeout(timer);
      reject(new Error('WebSocket closed before message'));
    });
  });
}

function waitForClose(socket: WebSocket): Promise<number> {
  return new Promise((resolve) => {
    socket.once('close', (code) => resolve(code));
  });
}

describe('Realtime WebSocket (M13)', () => {
  let database: DatabaseHandle;
  let bundle: TestAppBundle | undefined;
  let emailSender: FakeEmailSender;
  let unique = 0;
  let port = 0;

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
        trustedOrigins: ['http://localhost:3000', 'http://localhost:5173'],
      },
      config: {
        realtime: {
          path: '/api/v1/realtime',
          heartbeatIntervalMs: 15_000,
          heartbeatTimeoutMs: 45_000,
          sessionRecheckIntervalMs: 60_000,
          maxConnectionsPerUser: 2,
          maxGlobalConnections: 50,
          maxMessageBytes: 24_576,
          maxMessagesPerWindow: 150,
          messageRateWindowMs: 10_000,
          maxProtocolViolations: 3,
          reconnectInitialDelayMs: 1_000,
          reconnectMaxDelayMs: 30_000,
          reconnectMaxAttempts: 12,
          healthyResetMs: 30_000,
        },
      },
    });
    await bundle.app.listen({ host: '127.0.0.1', port: 0 });
    const address = bundle.app.server.address();
    if (!address || typeof address === 'string') {
      throw new Error('Failed to bind test server');
    }
    port = address.port;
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

  async function registerAndCookie(email: string): Promise<string> {
    const signup = await app().app.inject({
      method: 'POST',
      url: `${AUTH_BASE_PATH}/sign-up/email`,
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost:3000',
      },
      payload: { email, password: PASSWORD, name: 'Realtime User' },
    });
    expect(signup.statusCode).toBe(200);
    return cookieHeader(signup.headers['set-cookie']);
  }

  function connect(headers: Record<string, string>): WebSocket {
    return new WebSocket(`ws://127.0.0.1:${port}/api/v1/realtime`, { headers });
  }

  it('rejects unauthenticated and untrusted origins', async () => {
    const unauthenticated = connect({ origin: 'http://localhost:5173' });
    const unauthCode = await waitForClose(unauthenticated);
    expect(unauthCode).toBe(4401);

    const cookie = await registerAndCookie(`rt.untrusted.${unique}@example.com`);
    const badOrigin = connect({ cookie, origin: 'https://evil.example' });
    const badOriginCode = await waitForClose(badOrigin);
    expect(badOriginCode).toBe(1008);
  });

  it('accepts an authenticated desktop-origin connection and answers heartbeats', async () => {
    const cookie = await registerAndCookie(`rt.ok.${unique}@example.com`);
    const socket = connect({ cookie, origin: 'http://localhost:5173' });
    await waitForOpen(socket);

    const readyRaw = await waitForMessage(socket);
    const ready = parseServerToClientMessage(readyRaw);
    expect(ready.ok).toBe(true);
    if (ready.ok) {
      expect(ready.message.type).toBe('connection.ready');
      if (ready.message.type === 'connection.ready') {
        expect(ready.message.payload.protocolVersion).toBe(REALTIME_PROTOCOL_VERSION);
        expect(ready.message.payload.connectionId).toMatch(/^[0-9a-f-]{36}$/i);
      }
    }

    const ping = createConnectionPingMessage();
    socket.send(serializeRealtimeMessage(ping));
    const pongRaw = await waitForMessage(socket);
    const pong = parseServerToClientMessage(pongRaw);
    expect(pong.ok).toBe(true);
    if (pong.ok && pong.message.type === 'connection.pong') {
      expect(pong.message.payload.replyToMessageId).toBe(ping.messageId);
    }

    socket.close();
    await waitForClose(socket);
  });

  it('rejects unsupported protocol versions without crashing the server', async () => {
    const cookie = await registerAndCookie(`rt.badproto.${unique}@example.com`);
    const socket = connect({ cookie, origin: 'http://localhost:5173' });
    await waitForOpen(socket);
    await waitForMessage(socket);

    socket.send(
      JSON.stringify({
        protocolVersion: 99,
        messageId: randomUUID(),
        type: 'connection.ping',
        timestamp: new Date().toISOString(),
        payload: {},
      }),
    );

    const errorRaw = await waitForMessage(socket);
    const error = parseServerToClientMessage(errorRaw);
    expect(error.ok).toBe(true);
    if (error.ok && error.message.type === 'connection.error') {
      expect(error.message.payload.code).toBe('UNSUPPORTED_PROTOCOL_VERSION');
    }

    const closed = await waitForClose(socket);
    expect(closed).toBe(1002);
  });

  it('enforces per-user connection limits', async () => {
    const cookie = await registerAndCookie(`rt.limit.${unique}@example.com`);

    const firstOpen = new Promise<WebSocket>((resolve, reject) => {
      const socket = connect({ cookie, origin: 'http://localhost:5173' });
      socket.once('open', () => resolve(socket));
      socket.once('error', reject);
    });
    const secondOpen = new Promise<WebSocket>((resolve, reject) => {
      const socket = connect({ cookie, origin: 'http://localhost:5173' });
      socket.once('open', () => resolve(socket));
      socket.once('error', reject);
    });
    const [first, second] = await Promise.all([firstOpen, secondOpen]);
    await Promise.all([waitForMessage(first), waitForMessage(second)]);

    const third = connect({ cookie, origin: 'http://localhost:5173' });
    const code = await waitForClose(third);
    expect(code).toBe(4429);

    first.close();
    second.close();
    await Promise.all([waitForClose(first), waitForClose(second)]);
  });

  it('supports repeated connect/disconnect cycles without exhausting the per-user limit', async () => {
    const cookie = await registerAndCookie(`rt.cycle.${unique}@example.com`);
    const cycles = 6;

    for (let i = 0; i < cycles; i += 1) {
      const socket = connect({ cookie, origin: 'http://localhost:5173' });
      await waitForOpen(socket);
      const readyRaw = await waitForMessage(socket);
      const ready = parseServerToClientMessage(readyRaw);
      expect(ready.ok).toBe(true);
      if (ready.ok) {
        expect(ready.message.type).toBe('connection.ready');
      }
      socket.close();
      await waitForClose(socket);
    }

    // After clean teardowns, a new connection must still be accepted.
    const finalSocket = connect({ cookie, origin: 'http://localhost:5173' });
    await waitForOpen(finalSocket);
    await waitForMessage(finalSocket);
    finalSocket.close();
    await waitForClose(finalSocket);
  });
});
