import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';

import { FakeLiveTranscriptionProvider } from '@project/ai';
import { AUTH_BASE_PATH, FakeEmailSender } from '@project/auth';
import { ensureMigratedTestDatabase, truncateAllTables, type DatabaseHandle } from '@project/db';
import {
  TRANSCRIPTION_AUDIO_ENCODING,
  TRANSCRIPTION_CHANNEL_COUNT,
  TRANSCRIPTION_SAMPLE_RATE_HZ,
  createAudioChunkMessage,
  createTranscriptionStartMessage,
  createTranscriptionStopMessage,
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

async function waitForType(
  socket: WebSocket,
  type: string,
  timeoutMs = 10_000,
): Promise<ReturnType<typeof parseServerToClientMessage>> {
  return await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timeout waiting for ${type}`)), timeoutMs);
    const onMessage = (data: WebSocket.RawData) => {
      const text = typeof data === 'string' ? data : data.toString('utf8');
      const parsed = parseServerToClientMessage(text);
      if (parsed.ok && parsed.message.type === type) {
        clearTimeout(timer);
        socket.off('message', onMessage);
        resolve(parsed);
      }
    };
    socket.on('message', onMessage);
  });
}

describe('Realtime transcription (M14)', () => {
  let database: DatabaseHandle;
  let bundle: TestAppBundle | undefined;
  let emailSender: FakeEmailSender;
  let unique = 0;
  let port = 0;
  let provider: FakeLiveTranscriptionProvider;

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
    provider = new FakeLiveTranscriptionProvider();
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
      transcriptionProviderFactory: () => provider,
      config: {
        transcription: {
          enabled: true,
          provider: 'openai-realtime',
          openaiApiKey: 'test-key',
          openaiRealtimeUrl: 'wss://example.test/v1/realtime?intent=transcription',
          model: 'gpt-4o-mini-transcribe',
          maxStreamsPerUser: 1,
          maxGlobalStreams: 10,
          maxStreamDurationMs: 60_000,
          maxAudioBytesPerStream: 1_000_000,
          maxChunksPerWindow: 120,
          chunkRateWindowMs: 10_000,
          providerConnectTimeoutMs: 5_000,
          providerShutdownTimeoutMs: 1_000,
          maxPendingProviderBytes: 64_000,
          commitSilenceMs: 700,
        },
      },
    });

    await bundle.app.listen({ host: '127.0.0.1', port: 0 });
    const address = bundle.app.server.address();
    if (!address || typeof address === 'string') {
      throw new Error('Expected TCP address');
    }
    port = address.port;
  }, 60_000);

  afterAll(async () => {
    if (bundle) {
      await bundle.close();
    }
    await database.close().catch(() => undefined);
  });

  async function signIn(): Promise<string> {
    const email = `m14-${unique}@example.com`;
    const signUp = await bundle!.app.inject({
      method: 'POST',
      url: `${AUTH_BASE_PATH}/sign-up/email`,
      headers: { origin: 'http://localhost:5173' },
      payload: { email, password: PASSWORD, name: 'M14 User' },
    });
    expect(signUp.statusCode).toBeLessThan(400);
    return cookieHeader(signUp.headers['set-cookie']);
  }

  it('rejects unauthenticated transcription starts and accepts authenticated audio', async () => {
    const unauth = new WebSocket(`ws://127.0.0.1:${port}/api/v1/realtime`, {
      headers: { Origin: 'http://localhost:5173' },
    });
    const unauthClosed = await new Promise<number>((resolve) => {
      unauth.once('close', (code) => resolve(code));
      unauth.once('open', () => undefined);
    });
    expect(unauthClosed).toBe(4401);

    const cookie = await signIn();
    const socket = new WebSocket(`ws://127.0.0.1:${port}/api/v1/realtime`, {
      headers: {
        Origin: 'http://localhost:5173',
        Cookie: cookie,
      },
    });
    await waitForOpen(socket);
    await waitForType(socket, 'connection.ready');

    const streamId = randomUUID();
    socket.send(
      serializeRealtimeMessage(
        createTranscriptionStartMessage({
          streamId,
          audioFormat: {
            encoding: TRANSCRIPTION_AUDIO_ENCODING,
            sampleRateHz: TRANSCRIPTION_SAMPLE_RATE_HZ,
            channelCount: TRANSCRIPTION_CHANNEL_COUNT,
          },
        }),
      ),
    );

    await waitForType(socket, 'transcription.ready');

    socket.send(
      serializeRealtimeMessage(
        createAudioChunkMessage({
          streamId,
          sequence: 0,
          encoding: TRANSCRIPTION_AUDIO_ENCODING,
          sampleRateHz: TRANSCRIPTION_SAMPLE_RATE_HZ,
          channelCount: TRANSCRIPTION_CHANNEL_COUNT,
          audioBase64: Buffer.alloc(200).toString('base64'),
        }),
      ),
    );

    const partial = await waitForType(socket, 'transcript.partial');
    expect(partial.ok).toBe(true);
    const final = await waitForType(socket, 'transcript.final');
    expect(final.ok).toBe(true);

    socket.send(
      serializeRealtimeMessage(
        createTranscriptionStopMessage({
          streamId,
          requestId: randomUUID(),
        }),
      ),
    );
    await waitForType(socket, 'transcription.stopped');
    socket.close();
  }, 60_000);
});
