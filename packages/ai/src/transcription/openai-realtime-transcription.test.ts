import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  classifyProviderError,
  createOpenAiRealtimeTranscriptionProvider,
} from './openai-realtime-transcription.js';
import type { LiveTranscriptionProviderEvent } from './types.js';

class FakeSocket extends EventEmitter {
  static OPEN = 1;
  static CONNECTING = 0;
  static CLOSED = 3;
  readyState = FakeSocket.CONNECTING;
  readonly sent: unknown[] = [];
  readonly headers: Record<string, string>;

  constructor(_url: string, options: { headers?: Record<string, string> }) {
    super();
    this.headers = options.headers ?? {};
    setTimeout(() => {
      this.readyState = FakeSocket.OPEN;
      this.emit('open');
    }, 0);
  }

  send(payload: string): void {
    this.sent.push(JSON.parse(payload) as unknown);
  }

  close(): void {
    this.readyState = FakeSocket.CLOSED;
    this.emit('close');
  }
}

describe('OpenAiRealtimeTranscriptionProvider', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('does not use the retired Realtime Beta header', () => {
    const sourcePath = path.join(
      path.dirname(fileURLToPath(import.meta.url)),
      'openai-realtime-transcription.ts',
    );
    const source = readFileSync(sourcePath, 'utf8');
    expect(source).not.toMatch(/['"]OpenAI-Beta['"]\s*:/);
    expect(source).not.toContain('realtime=v1');
    expect(source).toContain('Authorization');
  });

  it('classifies provider failures into actionable categories', () => {
    expect(
      classifyProviderError({ code: 'invalid_api_key', type: 'invalid_request_error' }),
    ).toEqual({
      code: 'TRANSCRIPTION_PROVIDER_REJECTED',
      category: 'provider_auth',
    });
    expect(
      classifyProviderError({
        code: 'beta_api_shape_disabled',
        type: 'invalid_request_error',
        message: 'The Realtime Beta API is no longer supported.',
      }),
    ).toEqual({
      code: 'TRANSCRIPTION_PROVIDER_REJECTED',
      category: 'unsupported_configuration',
    });
    expect(
      classifyProviderError({
        type: 'invalid_request_error',
        message: 'Error committing input audio buffer: the buffer is empty.',
      }),
    ).toEqual({
      code: 'TRANSCRIPTION_INCOMPLETE',
      category: 'empty_buffer',
    });
    expect(
      classifyProviderError({ code: 'rate_limit_exceeded', type: 'rate_limit_error' }),
    ).toEqual({
      code: 'TRANSCRIPTION_PROVIDER_UNAVAILABLE',
      category: 'rate_limited',
    });
    expect(
      classifyProviderError({
        code: 'credit_balance_exhausted',
        type: 'insufficient_quota',
        message: 'You have no credits remaining.',
      }),
    ).toEqual({
      code: 'TRANSCRIPTION_PROVIDER_REJECTED',
      category: 'billing_quota',
    });
    expect(classifyProviderError({ code: 'server_error', type: 'server_error' })).toEqual({
      code: 'TRANSCRIPTION_PROVIDER_UNAVAILABLE',
      category: 'provider_unavailable',
    });
  });

  it('configures a transcription session and normalizes append/partial/final events', async () => {
    vi.useFakeTimers();
    const socketBox: { current: FakeSocket | null } = { current: null };
    const WebSocketFactory = Object.assign(
      vi.fn(function WebSocketFactory(url: string, options: { headers?: Record<string, string> }) {
        socketBox.current = new FakeSocket(url, options);
        return socketBox.current;
      }),
      {
        OPEN: FakeSocket.OPEN,
        CONNECTING: FakeSocket.CONNECTING,
        CLOSED: FakeSocket.CLOSED,
      },
    );

    const provider = createOpenAiRealtimeTranscriptionProvider({
      apiKey: 'test-key',
      realtimeUrl: 'wss://example.test/v1/realtime?intent=transcription',
      connectTimeoutMs: 5_000,
      maxPendingBytes: 64_000,
      commitSilenceMs: 700,
      webSocketFactory: WebSocketFactory as unknown as typeof import('ws').default,
    });

    const events: LiveTranscriptionProviderEvent[] = [];
    const sessionPromise = provider.createSession({
      model: 'gpt-live-transcribe',
      onEvent: (event) => {
        events.push(event);
      },
    });

    await vi.advanceTimersByTimeAsync(1);
    const socket = socketBox.current;
    expect(socket).not.toBeNull();
    if (!socket) {
      throw new Error('Expected fake socket');
    }
    expect(socket.headers.Authorization).toBe('Bearer test-key');
    expect(socket.headers['OpenAI-Beta']).toBeUndefined();
    expect(socket.sent[0]).toMatchObject({
      type: 'session.update',
      session: {
        type: 'transcription',
        audio: {
          input: {
            format: { type: 'audio/pcm', rate: 24_000 },
            transcription: { model: 'gpt-live-transcribe', delay: 'low' },
            turn_detection: null,
          },
        },
      },
    });

    socket.emit('message', Buffer.from(JSON.stringify({ type: 'session.updated' }), 'utf8'));
    const session = await sessionPromise;

    const pcm = Buffer.alloc(4800, 1);
    session.appendAudio(pcm);
    expect(socket.sent.at(-1)).toMatchObject({
      type: 'input_audio_buffer.append',
      audio: pcm.toString('base64'),
    });

    socket.emit(
      'message',
      Buffer.from(
        JSON.stringify({
          type: 'conversation.item.input_audio_transcription.delta',
          item_id: 'item_1',
          delta: 'hello',
        }),
        'utf8',
      ),
    );
    socket.emit(
      'message',
      Buffer.from(
        JSON.stringify({
          type: 'conversation.item.input_audio_transcription.completed',
          item_id: 'item_1',
          transcript: 'hello there',
          usage: {
            type: 'tokens',
            total_tokens: 26,
            input_tokens: 17,
            output_tokens: 9,
          },
        }),
        'utf8',
      ),
    );

    expect(events.filter((event) => event.kind === 'partial')).toHaveLength(1);
    expect(events.filter((event) => event.kind === 'final')).toHaveLength(1);
    expect(events.find((event) => event.kind === 'final')).toMatchObject({
      usage: {
        type: 'tokens',
        inputTokens: 17,
        outputTokens: 9,
        totalTokens: 26,
      },
    });
    expect(session.getDiagnostics?.()).toMatchObject({
      appendCount: 1,
      appendBytes: 4800,
      partialEventCount: 1,
      finalEventCount: 1,
      ready: true,
    });

    session.commit();
    expect(socket.sent.at(-1)).toEqual({ type: 'input_audio_buffer.commit' });
    expect(session.getDiagnostics?.()?.commitCount).toBe(1);

    // Second commit with empty buffer must be a no-op.
    session.commit();
    expect(session.getDiagnostics?.()?.commitCount).toBe(1);

    const closePromise = session.close({ timeoutMs: 300 });
    await vi.advanceTimersByTimeAsync(400);
    await closePromise;
  });

  it('does not commit or fail when stopping with an empty buffer', async () => {
    vi.useFakeTimers();
    const socketBox: { current: FakeSocket | null } = { current: null };
    const WebSocketFactory = Object.assign(
      vi.fn(function WebSocketFactory(url: string, options: { headers?: Record<string, string> }) {
        socketBox.current = new FakeSocket(url, options);
        return socketBox.current;
      }),
      {
        OPEN: FakeSocket.OPEN,
        CONNECTING: FakeSocket.CONNECTING,
        CLOSED: FakeSocket.CLOSED,
      },
    );

    const provider = createOpenAiRealtimeTranscriptionProvider({
      apiKey: 'test-key',
      realtimeUrl: 'wss://example.test/v1/realtime?intent=transcription',
      connectTimeoutMs: 5_000,
      maxPendingBytes: 64_000,
      commitSilenceMs: 700,
      webSocketFactory: WebSocketFactory as unknown as typeof import('ws').default,
    });

    const events: LiveTranscriptionProviderEvent[] = [];
    const sessionPromise = provider.createSession({
      model: 'gpt-live-transcribe',
      onEvent: (event) => {
        events.push(event);
      },
    });
    await vi.advanceTimersByTimeAsync(1);
    const socket = socketBox.current;
    if (!socket) {
      throw new Error('Expected fake socket');
    }
    socket.emit('message', Buffer.from(JSON.stringify({ type: 'session.updated' }), 'utf8'));
    const session = await sessionPromise;

    socket.emit(
      'message',
      Buffer.from(
        JSON.stringify({
          type: 'error',
          error: {
            type: 'invalid_request_error',
            message: 'Error committing input audio buffer: the buffer is empty.',
          },
        }),
        'utf8',
      ),
    );
    expect(events.some((event) => event.kind === 'error')).toBe(false);

    const beforeCloseSent = socket.sent.length;
    const closePromise = session.close({ timeoutMs: 100 });
    await vi.advanceTimersByTimeAsync(150);
    await closePromise;
    expect(socket.sent.slice(beforeCloseSent)).not.toContainEqual({
      type: 'input_audio_buffer.commit',
    });
    expect(events.filter((event) => event.kind === 'error')).toHaveLength(0);
  });

  it('commits on stop with audio, delivers final, then closes', async () => {
    vi.useFakeTimers();
    const socketBox: { current: FakeSocket | null } = { current: null };
    const WebSocketFactory = Object.assign(
      vi.fn(function WebSocketFactory(url: string, options: { headers?: Record<string, string> }) {
        socketBox.current = new FakeSocket(url, options);
        return socketBox.current;
      }),
      {
        OPEN: FakeSocket.OPEN,
        CONNECTING: FakeSocket.CONNECTING,
        CLOSED: FakeSocket.CLOSED,
      },
    );

    const provider = createOpenAiRealtimeTranscriptionProvider({
      apiKey: 'test-key',
      realtimeUrl: 'wss://example.test/v1/realtime?intent=transcription',
      connectTimeoutMs: 5_000,
      maxPendingBytes: 64_000,
      commitSilenceMs: 700,
      webSocketFactory: WebSocketFactory as unknown as typeof import('ws').default,
    });

    const events: LiveTranscriptionProviderEvent[] = [];
    const sessionPromise = provider.createSession({
      model: 'gpt-live-transcribe',
      onEvent: (event) => {
        events.push(event);
      },
    });
    await vi.advanceTimersByTimeAsync(1);
    const socket = socketBox.current;
    if (!socket) {
      throw new Error('Expected fake socket');
    }
    socket.emit('message', Buffer.from(JSON.stringify({ type: 'session.updated' }), 'utf8'));
    const session = await sessionPromise;

    session.appendAudio(Buffer.alloc(4800, 1));
    const closePromise = session.close({ timeoutMs: 500 });
    expect(socket.sent.at(-1)).toEqual({ type: 'input_audio_buffer.commit' });

    socket.emit(
      'message',
      Buffer.from(
        JSON.stringify({
          type: 'conversation.item.input_audio_transcription.completed',
          item_id: 'item_stop',
          transcript: 'spoken phrase',
        }),
        'utf8',
      ),
    );
    await vi.advanceTimersByTimeAsync(50);
    await closePromise;

    expect(events.some((event) => event.kind === 'final' && event.text === 'spoken phrase')).toBe(
      true,
    );
    expect(session.getDiagnostics?.()?.commitCount).toBe(1);
    expect(session.getDiagnostics?.()?.finalEventCount).toBe(1);
  });

  it('soft-fails provider commit errors while finalizing', async () => {
    vi.useFakeTimers();
    const socketBox: { current: FakeSocket | null } = { current: null };
    const WebSocketFactory = Object.assign(
      vi.fn(function WebSocketFactory(url: string, options: { headers?: Record<string, string> }) {
        socketBox.current = new FakeSocket(url, options);
        return socketBox.current;
      }),
      {
        OPEN: FakeSocket.OPEN,
        CONNECTING: FakeSocket.CONNECTING,
        CLOSED: FakeSocket.CLOSED,
      },
    );

    const provider = createOpenAiRealtimeTranscriptionProvider({
      apiKey: 'test-key',
      realtimeUrl: 'wss://example.test/v1/realtime?intent=transcription',
      connectTimeoutMs: 5_000,
      maxPendingBytes: 64_000,
      commitSilenceMs: 700,
      webSocketFactory: WebSocketFactory as unknown as typeof import('ws').default,
    });

    const events: LiveTranscriptionProviderEvent[] = [];
    const sessionPromise = provider.createSession({
      model: 'gpt-live-transcribe',
      onEvent: (event) => {
        events.push(event);
      },
    });
    await vi.advanceTimersByTimeAsync(1);
    const socket = socketBox.current;
    if (!socket) {
      throw new Error('Expected fake socket');
    }
    socket.emit('message', Buffer.from(JSON.stringify({ type: 'session.updated' }), 'utf8'));
    const session = await sessionPromise;
    session.appendAudio(Buffer.alloc(2400, 1));

    const closePromise = session.close({ timeoutMs: 200 });
    socket.emit(
      'message',
      Buffer.from(
        JSON.stringify({
          type: 'error',
          error: {
            type: 'invalid_request_error',
            code: 'invalid_value',
            param: 'audio',
            message: 'Error committing input audio buffer: the buffer is empty.',
          },
        }),
        'utf8',
      ),
    );
    await vi.advanceTimersByTimeAsync(250);
    await closePromise;

    expect(events.filter((event) => event.kind === 'error')).toHaveLength(0);
  });

  it('times out finalization and cleans up the provider socket', async () => {
    vi.useFakeTimers();
    const socketBox: { current: FakeSocket | null } = { current: null };
    const WebSocketFactory = Object.assign(
      vi.fn(function WebSocketFactory(url: string, options: { headers?: Record<string, string> }) {
        socketBox.current = new FakeSocket(url, options);
        return socketBox.current;
      }),
      {
        OPEN: FakeSocket.OPEN,
        CONNECTING: FakeSocket.CONNECTING,
        CLOSED: FakeSocket.CLOSED,
      },
    );

    const provider = createOpenAiRealtimeTranscriptionProvider({
      apiKey: 'test-key',
      realtimeUrl: 'wss://example.test/v1/realtime?intent=transcription',
      connectTimeoutMs: 5_000,
      maxPendingBytes: 64_000,
      commitSilenceMs: 700,
      webSocketFactory: WebSocketFactory as unknown as typeof import('ws').default,
    });

    const events: LiveTranscriptionProviderEvent[] = [];
    const sessionPromise = provider.createSession({
      model: 'gpt-live-transcribe',
      onEvent: (event) => {
        events.push(event);
      },
    });
    await vi.advanceTimersByTimeAsync(1);
    const socket = socketBox.current;
    if (!socket) {
      throw new Error('Expected fake socket');
    }
    socket.emit('message', Buffer.from(JSON.stringify({ type: 'session.updated' }), 'utf8'));
    const session = await sessionPromise;
    session.appendAudio(Buffer.alloc(2400, 1));

    const closePromise = session.close({ timeoutMs: 120 });
    await vi.advanceTimersByTimeAsync(200);
    await closePromise;

    expect(socket.readyState).toBe(FakeSocket.CLOSED);
    expect(session.getDiagnostics?.()?.closed).toBe(true);
    expect(events.some((event) => event.kind === 'closed')).toBe(true);
  });

  it('ignores repeated commit after buffer already flushed', async () => {
    vi.useFakeTimers();
    const socketBox: { current: FakeSocket | null } = { current: null };
    const WebSocketFactory = Object.assign(
      vi.fn(function WebSocketFactory(url: string, options: { headers?: Record<string, string> }) {
        socketBox.current = new FakeSocket(url, options);
        return socketBox.current;
      }),
      {
        OPEN: FakeSocket.OPEN,
        CONNECTING: FakeSocket.CONNECTING,
        CLOSED: FakeSocket.CLOSED,
      },
    );

    const provider = createOpenAiRealtimeTranscriptionProvider({
      apiKey: 'test-key',
      realtimeUrl: 'wss://example.test/v1/realtime?intent=transcription',
      connectTimeoutMs: 5_000,
      maxPendingBytes: 64_000,
      commitSilenceMs: 700,
      webSocketFactory: WebSocketFactory as unknown as typeof import('ws').default,
    });

    const sessionPromise = provider.createSession({
      model: 'gpt-live-transcribe',
      onEvent: () => undefined,
    });
    await vi.advanceTimersByTimeAsync(1);
    const socket = socketBox.current;
    if (!socket) {
      throw new Error('Expected fake socket');
    }
    socket.emit('message', Buffer.from(JSON.stringify({ type: 'session.updated' }), 'utf8'));
    const session = await sessionPromise;
    session.appendAudio(Buffer.alloc(2400, 1));
    session.commit();
    const afterFirst = socket.sent.filter(
      (payload) =>
        typeof payload === 'object' &&
        payload !== null &&
        (payload as { type?: string }).type === 'input_audio_buffer.commit',
    ).length;
    session.commit();
    session.commit();
    const afterRepeat = socket.sent.filter(
      (payload) =>
        typeof payload === 'object' &&
        payload !== null &&
        (payload as { type?: string }).type === 'input_audio_buffer.commit',
    ).length;
    expect(afterFirst).toBe(1);
    expect(afterRepeat).toBe(1);
  });

  it('commits a turn after trailing silence while silent chunks keep arriving', async () => {
    vi.useFakeTimers();
    const socketBox: { current: FakeSocket | null } = { current: null };
    const WebSocketFactory = Object.assign(
      vi.fn(function WebSocketFactory(url: string, options: { headers?: Record<string, string> }) {
        socketBox.current = new FakeSocket(url, options);
        return socketBox.current;
      }),
      {
        OPEN: FakeSocket.OPEN,
        CONNECTING: FakeSocket.CONNECTING,
        CLOSED: FakeSocket.CLOSED,
      },
    );

    const provider = createOpenAiRealtimeTranscriptionProvider({
      apiKey: 'test-key',
      realtimeUrl: 'wss://example.test/v1/realtime?intent=transcription',
      connectTimeoutMs: 5_000,
      maxPendingBytes: 64_000,
      commitSilenceMs: 700,
      minSpeechMs: 200,
      webSocketFactory: WebSocketFactory as unknown as typeof import('ws').default,
    });

    const sessionPromise = provider.createSession({
      model: 'gpt-live-transcribe',
      onEvent: () => undefined,
    });
    await vi.advanceTimersByTimeAsync(1);
    const socket = socketBox.current;
    if (!socket) {
      throw new Error('Expected fake socket');
    }
    socket.emit('message', Buffer.from(JSON.stringify({ type: 'session.updated' }), 'utf8'));
    const session = await sessionPromise;

    const speech = Buffer.alloc(4_800);
    for (let i = 0; i < 2_400; i += 1) {
      speech.writeInt16LE(4_000, i * 2);
    }
    const silence = Buffer.alloc(4_800);

    for (let i = 0; i < 3; i += 1) {
      session.appendAudio(speech);
      await vi.advanceTimersByTimeAsync(100);
    }
    for (let i = 0; i < 10; i += 1) {
      session.appendAudio(silence);
      await vi.advanceTimersByTimeAsync(100);
    }

    const commits = socket.sent.filter(
      (payload) =>
        typeof payload === 'object' &&
        payload !== null &&
        (payload as { type?: string }).type === 'input_audio_buffer.commit',
    );
    expect(commits.length).toBeGreaterThanOrEqual(1);
    expect(session.getDiagnostics?.()?.lastCommitReason).toBe('silence');
    expect(session.getDiagnostics?.()?.msSinceSpeechEndAtCommit).toBeGreaterThanOrEqual(700);
  });
});
