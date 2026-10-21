import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';

import { FakeConversationAssistanceService, FakeLiveTranscriptionProvider } from '@project/ai';
import { AUTH_BASE_PATH, FakeEmailSender } from '@project/auth';
import { ensureMigratedTestDatabase, truncateAllTables, type DatabaseHandle } from '@project/db';
import {
  TRANSCRIPTION_AUDIO_ENCODING,
  TRANSCRIPTION_CHANNEL_COUNT,
  TRANSCRIPTION_SAMPLE_RATE_HZ,
  createAssistanceConfigureMessage,
  createAssistanceRequestMessage,
  createAudioChunkMessage,
  createTranscriptionStartMessage,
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

async function waitUntil(
  predicate: () => boolean,
  timeoutMs: number,
  label: string,
): Promise<void> {
  const started = Date.now();
  while (!predicate()) {
    if (Date.now() - started > timeoutMs) {
      throw new Error(`Timeout waiting for ${label}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

describe('Realtime assistance (M15)', () => {
  let database: DatabaseHandle;
  let bundle: TestAppBundle | undefined;
  let emailSender: FakeEmailSender;
  let unique = 0;
  let port = 0;
  let transcriptionProvider: FakeLiveTranscriptionProvider;
  let assistanceService: FakeConversationAssistanceService;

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
    transcriptionProvider = new FakeLiveTranscriptionProvider();
    assistanceService = new FakeConversationAssistanceService();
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
      transcriptionProviderFactory: () => transcriptionProvider,
      assistanceServiceFactory: () => assistanceService,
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
        assistance: {
          enabled: true,
          textProvider: 'openai',
          openaiApiKey: 'test-key',
          model: 'gpt-4.1-nano',
          requestTimeoutMs: 5_000,
          maxOutputTokens: 200,
          maxContextSegments: 12,
          maxSegmentChars: 1_500,
          maxSuggestionChars: 2_000,
          autoDebounceMs: 20,
          autoCooldownMs: 10,
          continuationWindowMs: 150,
          maxGenerationsPerWindow: 20,
          generationWindowMs: 60_000,
          maxConcurrentPerStream: 1,
          maxGlobalConcurrent: 10,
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
    const email = `m15-${unique}@example.com`;
    const signUp = await bundle!.app.inject({
      method: 'POST',
      url: `${AUTH_BASE_PATH}/sign-up/email`,
      headers: { origin: 'http://localhost:5173' },
      payload: { email, password: PASSWORD, name: 'M15 User' },
    });
    expect(signUp.statusCode).toBeLessThan(400);
    return cookieHeader(signUp.headers['set-cookie']);
  }

  async function openAuthedSocket(): Promise<WebSocket> {
    const cookie = await signIn();
    const socket = new WebSocket(`ws://127.0.0.1:${port}/api/v1/realtime`, {
      headers: {
        Origin: 'http://localhost:5173',
        Cookie: cookie,
      },
    });
    await waitForOpen(socket);
    await waitForType(socket, 'connection.ready');
    return socket;
  }

  async function startWithFinal(socket: WebSocket): Promise<string> {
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
    await waitForType(socket, 'transcript.final');
    return streamId;
  }

  it('rejects unauthenticated assistance and supports manual suggestions', async () => {
    const unauth = new WebSocket(`ws://127.0.0.1:${port}/api/v1/realtime`, {
      headers: { Origin: 'http://localhost:5173' },
    });
    const unauthClosed = await new Promise<number>((resolve) => {
      unauth.once('close', (code) => resolve(code));
      unauth.once('open', () => undefined);
    });
    expect(unauthClosed).toBe(4401);

    const socket = await openAuthedSocket();
    const streamId = await startWithFinal(socket);

    socket.send(
      serializeRealtimeMessage(
        createAssistanceConfigureMessage({
          streamId,
          automaticEnabled: false,
          conversationMode: 'general',
          responseStyle: 'concise',
          outputLanguage: 'en',
          disclosureAcknowledged: false,
        }),
      ),
    );
    await waitForType(socket, 'assistance.status');

    socket.send(
      serializeRealtimeMessage(
        createAssistanceRequestMessage({
          streamId,
          requestId: randomUUID(),
        }),
      ),
    );
    const suggestion = await waitForType(socket, 'assistance.suggestion');
    expect(suggestion.ok).toBe(true);
    if (suggestion.ok && suggestion.message.type === 'assistance.suggestion') {
      expect(suggestion.message.payload.suggestedReply.length).toBeGreaterThan(0);
      expect(suggestion.message.payload.automatic).toBe(false);
    }
    socket.close();
  }, 60_000);

  it('keeps automatic suggestions off until disclosure is acknowledged', async () => {
    const socket = await openAuthedSocket();
    const streamId = await startWithFinal(socket);
    const seen: string[] = [];
    socket.on('message', (data) => {
      const text = typeof data === 'string' ? data : data.toString('utf8');
      const parsed = parseServerToClientMessage(text);
      if (parsed.ok) {
        seen.push(parsed.message.type);
      }
    });

    // Without configure/disclosure, finalized audio must not create suggestions.
    await new Promise((resolve) => setTimeout(resolve, 80));
    expect(seen.includes('assistance.suggestion')).toBe(false);
    expect(seen.includes('assistance.skipped')).toBe(false);

    // Disclosure required: automaticEnabled without acknowledgement is rejected.
    socket.send(
      serializeRealtimeMessage(
        createAssistanceConfigureMessage({
          streamId,
          automaticEnabled: true,
          conversationMode: 'general',
          responseStyle: 'concise',
          outputLanguage: 'same',
          disclosureAcknowledged: false,
        }),
      ),
    );
    const invalid = await waitForType(socket, 'assistance.error');
    expect(invalid.ok).toBe(true);
    if (invalid.ok && invalid.message.type === 'assistance.error') {
      expect(invalid.message.payload.code).toBe('ASSISTANCE_INVALID_SETTINGS');
    }

    socket.send(
      serializeRealtimeMessage(
        createAssistanceConfigureMessage({
          streamId,
          automaticEnabled: true,
          conversationMode: 'general',
          responseStyle: 'concise',
          outputLanguage: 'same',
          disclosureAcknowledged: true,
        }),
      ),
    );
    await waitForType(socket, 'assistance.status');
    socket.close();
  }, 60_000);

  it('automatically generates an answer for an eligible finalized question when enabled', async () => {
    transcriptionProvider.finalText = 'What is JavaScript?';
    const socket = await openAuthedSocket();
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

    // Configure automatic assistance before the finalized transcript arrives.
    socket.send(
      serializeRealtimeMessage(
        createAssistanceConfigureMessage({
          streamId,
          automaticEnabled: true,
          conversationMode: 'general',
          responseStyle: 'concise',
          outputLanguage: 'en',
          disclosureAcknowledged: true,
        }),
      ),
    );
    await waitForType(socket, 'assistance.status');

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
    await waitForType(socket, 'transcript.final');

    const suggestion = await waitForType(socket, 'assistance.suggestion', 15_000);
    expect(suggestion.ok).toBe(true);
    if (suggestion.ok && suggestion.message.type === 'assistance.suggestion') {
      expect(suggestion.message.payload.automatic).toBe(true);
      expect(suggestion.message.payload.suggestedReply.length).toBeGreaterThan(0);
      expect(suggestion.message.payload.triggerType).toBe('question');
    }

    expect(assistanceService.lastRequest?.automatic).toBe(true);
    socket.close();
  }, 60_000);

  it('does not auto-generate when automatic suggestions remain disabled', async () => {
    transcriptionProvider.finalText = 'What is TypeScript?';
    const socket = await openAuthedSocket();
    await startWithFinal(socket);
    const seen: string[] = [];
    socket.on('message', (data) => {
      const text = typeof data === 'string' ? data : data.toString('utf8');
      const parsed = parseServerToClientMessage(text);
      if (parsed.ok) {
        seen.push(parsed.message.type);
      }
    });

    await new Promise((resolve) => setTimeout(resolve, 120));
    expect(seen.includes('assistance.suggestion')).toBe(false);
    expect(seen.includes('assistance.skipped')).toBe(false);
    expect(assistanceService.lastRequest).toBeNull();
    socket.close();
  }, 60_000);

  it('generates a second automatic answer for a later distinct question in the same stream', async () => {
    transcriptionProvider.respondEveryChunk = true;
    transcriptionProvider.finalText = 'What is JavaScript?';
    const socket = await openAuthedSocket();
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
        createAssistanceConfigureMessage({
          streamId,
          automaticEnabled: true,
          conversationMode: 'general',
          responseStyle: 'concise',
          outputLanguage: 'en',
          disclosureAcknowledged: true,
        }),
      ),
    );
    await waitForType(socket, 'assistance.status');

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
    await waitForType(socket, 'transcript.final');
    const first = await waitForType(socket, 'assistance.suggestion', 15_000);
    expect(first.ok).toBe(true);
    if (!first.ok || first.message.type !== 'assistance.suggestion') {
      throw new Error('expected first assistance.suggestion');
    }
    const firstRequestId = first.message.payload.requestId;

    transcriptionProvider.finalText = 'What is TypeScript?';
    socket.send(
      serializeRealtimeMessage(
        createAudioChunkMessage({
          streamId,
          sequence: 1,
          encoding: TRANSCRIPTION_AUDIO_ENCODING,
          sampleRateHz: TRANSCRIPTION_SAMPLE_RATE_HZ,
          channelCount: TRANSCRIPTION_CHANNEL_COUNT,
          audioBase64: Buffer.alloc(200).toString('base64'),
        }),
      ),
    );
    await waitForType(socket, 'transcript.final');
    const second = await waitForType(socket, 'assistance.suggestion', 15_000);
    expect(second.ok).toBe(true);
    if (second.ok && second.message.type === 'assistance.suggestion') {
      expect(second.message.payload.automatic).toBe(true);
      expect(second.message.payload.requestId).not.toBe(firstRequestId);
      expect(second.message.payload.suggestedReply.length).toBeGreaterThan(0);
    }

    transcriptionProvider.respondEveryChunk = false;
    socket.close();
  }, 60_000);

  it('waits for continuation before answering an incomplete automatic turn', async () => {
    transcriptionProvider.respondEveryChunk = true;
    transcriptionProvider.finalText = 'What would happen to the rest of the batch if';
    const socket = await openAuthedSocket();
    const streamId = randomUUID();
    const phases: string[] = [];
    socket.on('message', (data) => {
      const text = typeof data === 'string' ? data : data.toString('utf8');
      const parsed = parseServerToClientMessage(text);
      if (parsed.ok && parsed.message.type === 'assistance.status') {
        phases.push(parsed.message.payload.phase);
      }
    });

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
        createAssistanceConfigureMessage({
          streamId,
          automaticEnabled: true,
          conversationMode: 'general',
          responseStyle: 'concise',
          outputLanguage: 'en',
          disclosureAcknowledged: true,
        }),
      ),
    );
    await waitForType(socket, 'assistance.status');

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
    await waitForType(socket, 'transcript.final');

    await waitUntil(() => phases.includes('awaiting_continuation'), 5_000, 'awaiting_continuation');
    expect(phases.includes('generating')).toBe(false);

    transcriptionProvider.finalText = 'one payment request timed out?';
    socket.send(
      serializeRealtimeMessage(
        createAudioChunkMessage({
          streamId,
          sequence: 1,
          encoding: TRANSCRIPTION_AUDIO_ENCODING,
          sampleRateHz: TRANSCRIPTION_SAMPLE_RATE_HZ,
          channelCount: TRANSCRIPTION_CHANNEL_COUNT,
          audioBase64: Buffer.alloc(200).toString('base64'),
        }),
      ),
    );
    await waitForType(socket, 'transcript.final');
    const suggestion = await waitForType(socket, 'assistance.suggestion', 15_000);
    expect(suggestion.ok).toBe(true);
    if (suggestion.ok && suggestion.message.type === 'assistance.suggestion') {
      expect(suggestion.message.payload.automatic).toBe(true);
      expect(suggestion.message.payload.suggestedReply.length).toBeGreaterThan(0);
    }
    expect(assistanceService.lastRequest?.segments.some((s) => s.text.includes('batch'))).toBe(
      true,
    );

    transcriptionProvider.respondEveryChunk = false;
    socket.close();
  }, 60_000);

  it('discards a stale automatic suggestion when a newer manual request supersedes it', async () => {
    transcriptionProvider.finalText = 'What is JavaScript?';
    assistanceService.delayMs = 400;
    const socket = await openAuthedSocket();
    const streamId = await startWithFinal(socket);

    socket.send(
      serializeRealtimeMessage(
        createAssistanceConfigureMessage({
          streamId,
          automaticEnabled: true,
          conversationMode: 'general',
          responseStyle: 'concise',
          outputLanguage: 'en',
          disclosureAcknowledged: true,
        }),
      ),
    );
    await waitForType(socket, 'assistance.status');

    // Kick automatic generation on the existing final segment via a second final-like chunk path:
    // re-request with a distinct question after starting a delayed automatic cycle through manual overlap.
    const autoRequestId = randomUUID();
    socket.send(
      serializeRealtimeMessage(
        createAssistanceRequestMessage({
          streamId,
          requestId: autoRequestId,
        }),
      ),
    );

    // While the first generation is delayed, a second manual request aborts/supersedes it.
    await new Promise((resolve) => setTimeout(resolve, 40));
    const newerRequestId = randomUUID();
    socket.send(
      serializeRealtimeMessage(
        createAssistanceRequestMessage({
          streamId,
          requestId: newerRequestId,
        }),
      ),
    );

    const suggestions: Array<{ requestId: string }> = [];
    const done = waitForType(socket, 'assistance.suggestion', 15_000);
    socket.on('message', (data) => {
      const text = typeof data === 'string' ? data : data.toString('utf8');
      const parsed = parseServerToClientMessage(text);
      if (parsed.ok && parsed.message.type === 'assistance.suggestion') {
        suggestions.push({ requestId: parsed.message.payload.requestId });
      }
    });
    await done;

    // Allow the delayed first generation to finish (and be discarded server-side).
    await new Promise((resolve) => setTimeout(resolve, 500));

    expect(suggestions.some((item) => item.requestId === newerRequestId)).toBe(true);
    expect(suggestions.some((item) => item.requestId === autoRequestId)).toBe(false);

    assistanceService.delayMs = 0;
    socket.close();
  }, 60_000);
});
