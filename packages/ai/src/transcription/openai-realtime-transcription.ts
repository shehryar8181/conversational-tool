import WebSocket from 'ws';

import {
  TRANSCRIPTION_SAMPLE_RATE_HZ,
  isRecoverableTranscriptionError,
  safeTranscriptionErrorMessage,
  type TranscriptionErrorCode,
} from '@project/realtime';

import {
  createClientSpeechEndState,
  observeClientSpeechEnd,
  pcm16AvgAbsEnergy,
  type ClientSpeechEndState,
} from './client-speech-end.js';
import type {
  LiveTranscriptionProvider,
  LiveTranscriptionProviderEvent,
  LiveTranscriptionSession,
  LiveTranscriptionSessionOptions,
  TranscriptionProviderUsage,
} from './types.js';

export interface OpenAiRealtimeTranscriptionConfig {
  readonly apiKey: string;
  readonly realtimeUrl: string;
  readonly connectTimeoutMs: number;
  readonly maxPendingBytes: number;
  readonly commitSilenceMs: number;
  /** Minimum speech before a silence commit is allowed (ms). */
  readonly minSpeechMs?: number;
  /** Safety commit for a continuous turn without silence (ms). */
  readonly maxTurnMs?: number;
  readonly webSocketFactory?: typeof WebSocket;
}

const BYTES_PER_PCM16_SAMPLE = 2;

/**
 * Server-side OpenAI Realtime transcription adapter.
 * Credentials never leave the API process.
 *
 * URL: `wss://api.openai.com/v1/realtime?intent=transcription` (no `model` query param).
 * Session: `session.update` with `session.type: "transcription"`.
 * Uses the GA Realtime WebSocket (do not send the retired Realtime beta handshake header).
 */
export class OpenAiRealtimeTranscriptionProvider implements LiveTranscriptionProvider {
  readonly id = 'openai-realtime' as const;

  constructor(private readonly config: OpenAiRealtimeTranscriptionConfig) {}

  async createSession(options: LiveTranscriptionSessionOptions): Promise<LiveTranscriptionSession> {
    if (!this.config.apiKey) {
      throw createProviderError('TRANSCRIPTION_PROVIDER_REJECTED', false, 'missing_configuration');
    }

    const WebSocketImpl = this.config.webSocketFactory ?? WebSocket;
    const usesServerVad = !options.model.includes('gpt-live-transcribe');
    const partialTexts = new Map<string, string>();
    const finalizedSegments = new Set<string>();
    const segmentRevisions = new Map<string, number>();

    let settled = false;
    let ready = false;
    let closed = false;
    let finalizing = false;
    let uncommittedBytes = 0;
    let appendCount = 0;
    let appendBytes = 0;
    let partialEventCount = 0;
    let finalEventCount = 0;
    let commitCount = 0;
    let readyAtMs: number | null = null;
    let firstAppendAtMs: number | null = null;
    let firstPartialAtMs: number | null = null;
    let firstFinalAtMs: number | null = null;
    let lastCommitReason: 'silence' | 'max_turn' | 'explicit' | 'close' | null = null;
    let msSinceSpeechEndAtCommit: number | null = null;
    let vadState: ClientSpeechEndState = createClientSpeechEndState();
    const minSpeechMs = this.config.minSpeechMs ?? 250;
    const maxTurnMs = this.config.maxTurnMs ?? 30_000;
    const nowMs = (): number =>
      typeof performance !== 'undefined' && typeof performance.now === 'function'
        ? performance.now()
        : Date.now();
    let connectTimer: NodeJS.Timeout | null = null;
    let resolveSession!: (session: LiveTranscriptionSession) => void;
    let rejectSession!: (error: Error) => void;

    const sessionPromise = new Promise<LiveTranscriptionSession>((resolve, reject) => {
      resolveSession = resolve;
      rejectSession = reject;
    });

    const socket = new WebSocketImpl(this.config.realtimeUrl, {
      headers: {
        Authorization: `Bearer ${this.config.apiKey}`,
      },
    });

    const emit = (event: LiveTranscriptionProviderEvent): void => {
      if (closed && event.kind !== 'closed') {
        return;
      }
      options.onEvent(event);
    };

    const clearTimers = (): void => {
      if (connectTimer) {
        clearTimeout(connectTimer);
        connectTimer = null;
      }
    };

    const forceClose = (reason: string): void => {
      if (closed) {
        return;
      }
      closed = true;
      ready = false;
      clearTimers();
      try {
        if (
          socket.readyState === WebSocketImpl.OPEN ||
          socket.readyState === WebSocketImpl.CONNECTING
        ) {
          socket.close();
        }
      } catch {
        // ignore
      }
      emit({ kind: 'closed', reason });
    };

    const fail = (
      code: TranscriptionErrorCode,
      category: ProviderFailureCategory = 'provider_unavailable',
      diagnostics?: { readonly providerCode?: string; readonly providerType?: string },
    ): void => {
      const recoverable = isRecoverableTranscriptionError(code);
      const message = messageForProviderFailure(code, category);
      emit({
        kind: 'error',
        code,
        message,
        recoverable,
      });
      if (!settled) {
        settled = true;
        const rejected = createProviderError(code, recoverable, category);
        if (diagnostics?.providerCode) {
          (rejected as Error & { providerCode?: string }).providerCode = diagnostics.providerCode;
        }
        if (diagnostics?.providerType) {
          (rejected as Error & { providerType?: string }).providerType = diagnostics.providerType;
        }
        rejectSession(rejected);
      }
      forceClose('error');
    };

    const sendJson = (payload: Record<string, unknown>): void => {
      if (socket.readyState !== WebSocketImpl.OPEN) {
        return;
      }
      socket.send(JSON.stringify(payload));
    };

    const buildSessionUpdate = (): Record<string, unknown> => {
      const transcription: Record<string, unknown> = {
        model: options.model,
      };
      if (options.model.includes('gpt-live-transcribe')) {
        // Documented latency/accuracy knob for gpt-live-transcribe.
        transcription.delay = 'low';
      }
      if (options.languageHint) {
        if (options.model.includes('gpt-live-transcribe')) {
          transcription.languages = [options.languageHint];
        } else {
          transcription.language = options.languageHint;
        }
      }

      return {
        type: 'session.update',
        session: {
          type: 'transcription',
          audio: {
            input: {
              format: {
                type: 'audio/pcm',
                rate: TRANSCRIPTION_SAMPLE_RATE_HZ,
              },
              transcription,
              turn_detection: usesServerVad
                ? {
                    type: 'server_vad',
                    threshold: 0.5,
                    prefix_padding_ms: 200,
                    silence_duration_ms: 300,
                  }
                : null,
            },
          },
        },
      };
    };

    const commitIfNeeded = (
      reason: 'silence' | 'max_turn' | 'explicit' | 'close',
      msSinceSpeechEnd: number | null = null,
    ): boolean => {
      if (closed || !ready || uncommittedBytes <= 0) {
        return false;
      }
      sendJson({ type: 'input_audio_buffer.commit' });
      uncommittedBytes = 0;
      commitCount += 1;
      lastCommitReason = reason;
      msSinceSpeechEndAtCommit = msSinceSpeechEnd;
      if (reason === 'explicit' || reason === 'close') {
        const priorNoise = vadState.noiseFloor;
        vadState = createClientSpeechEndState();
        vadState.noiseFloor = priorNoise;
      }
      return true;
    };

    const session: LiveTranscriptionSession = {
      appendAudio: (pcm16le: Buffer): void => {
        if (closed || finalizing || !ready || pcm16le.length === 0) {
          return;
        }
        if (pcm16le.length > this.config.maxPendingBytes) {
          fail('TRANSCRIPTION_BACKPRESSURE');
          return;
        }
        sendJson({
          type: 'input_audio_buffer.append',
          audio: pcm16le.toString('base64'),
        });
        appendCount += 1;
        appendBytes += pcm16le.length;
        uncommittedBytes += pcm16le.length;
        if (firstAppendAtMs === null) {
          firstAppendAtMs = nowMs();
        }

        if (!usesServerVad) {
          const energy = pcm16AvgAbsEnergy(pcm16le);
          const samples = Math.floor(pcm16le.length / BYTES_PER_PCM16_SAMPLE);
          const chunkDurationMs = (samples / TRANSCRIPTION_SAMPLE_RATE_HZ) * 1_000;
          const decision = observeClientSpeechEnd({
            state: vadState,
            config: {
              commitSilenceMs: this.config.commitSilenceMs,
              minSpeechMs,
              maxTurnMs,
            },
            energy,
            nowMs: nowMs(),
            chunkDurationMs,
          });
          vadState = decision.state;
          if (decision.action === 'commit') {
            commitIfNeeded(decision.reason, decision.msSinceSpeechEnd);
          }
        }
      },
      commit: (): void => {
        commitIfNeeded('explicit');
      },
      close: async (closeOptions?: { timeoutMs?: number }): Promise<void> => {
        if (closed) {
          return;
        }
        finalizing = true;
        clearTimers();
        // Only commit when the provider buffer still has uncommitted audio.
        const didCommit = commitIfNeeded('close');
        const timeoutMs = closeOptions?.timeoutMs ?? 5_000;
        const finalizeWaitMs = appendCount > 0 ? Math.min(2_500, timeoutMs) : 0;
        if (finalizeWaitMs > 0) {
          // Wait for a final transcript when we just committed, or until prior finals exist.
          const targetFinals = didCommit ? finalEventCount + 1 : Math.max(1, finalEventCount);
          const waitStarted = Date.now();
          await new Promise<void>((resolveWait) => {
            const tick = (): void => {
              if (
                closed ||
                finalEventCount >= targetFinals ||
                Date.now() - waitStarted >= finalizeWaitMs
              ) {
                resolveWait();
                return;
              }
              setTimeout(tick, 25);
            };
            tick();
          });
        }
        if (closed) {
          return;
        }
        await new Promise<void>((resolveClose) => {
          const timer = setTimeout(
            () => {
              forceClose('shutdown-timeout');
              resolveClose();
            },
            Math.max(50, timeoutMs - finalizeWaitMs),
          );
          const onClose = (): void => {
            clearTimeout(timer);
            forceClose('client-close');
            resolveClose();
          };
          if (socket.readyState === WebSocketImpl.CLOSED) {
            onClose();
            return;
          }
          socket.once('close', onClose);
          try {
            socket.close();
          } catch {
            onClose();
          }
        });
      },
      getDiagnostics: () => ({
        appendCount,
        appendBytes,
        partialEventCount,
        finalEventCount,
        ready,
        closed,
        commitCount,
        uncommittedBytes,
        msToFirstAppend:
          readyAtMs !== null && firstAppendAtMs !== null
            ? Math.round(firstAppendAtMs - readyAtMs)
            : null,
        msToFirstPartial:
          readyAtMs !== null && firstPartialAtMs !== null
            ? Math.round(firstPartialAtMs - readyAtMs)
            : null,
        msToFirstFinal:
          readyAtMs !== null && firstFinalAtMs !== null
            ? Math.round(firstFinalAtMs - readyAtMs)
            : null,
        lastCommitReason,
        msSinceSpeechEndAtCommit,
      }),
    };

    connectTimer = setTimeout(() => {
      fail('TRANSCRIPTION_PROVIDER_TIMEOUT', 'network');
    }, this.config.connectTimeoutMs);

    socket.on('open', () => {
      sendJson(buildSessionUpdate());
    });

    socket.on('message', (data) => {
      let parsed: unknown;
      try {
        const text = typeof data === 'string' ? data : data.toString('utf8');
        parsed = JSON.parse(text) as unknown;
      } catch {
        return;
      }
      if (!parsed || typeof parsed !== 'object') {
        return;
      }
      const event = parsed as Record<string, unknown>;
      const type = typeof event.type === 'string' ? event.type : '';

      if (type === 'session.updated' || type === 'transcription_session.updated') {
        if (!settled) {
          settled = true;
          ready = true;
          readyAtMs = nowMs();
          clearTimers();
          resolveSession(session);
        }
        return;
      }

      if (type === 'error') {
        const errorObj =
          event.error && typeof event.error === 'object'
            ? (event.error as Record<string, unknown>)
            : {};
        const classified = classifyProviderError(errorObj);
        // Empty-buffer commit is a lifecycle no-op (stop without speech / already committed).
        if (classified.category === 'empty_buffer') {
          return;
        }
        // Soft-fail finalization errors so Stop Listening does not look like bad credentials.
        if (finalizing) {
          return;
        }
        fail(classified.code, classified.category, {
          providerCode: typeof errorObj.code === 'string' ? errorObj.code : undefined,
          providerType: typeof errorObj.type === 'string' ? errorObj.type : undefined,
        });
        return;
      }

      if (type === 'input_audio_buffer.committed') {
        uncommittedBytes = 0;
        return;
      }

      if (type === 'conversation.item.input_audio_transcription.delta') {
        const itemId = typeof event.item_id === 'string' ? event.item_id : 'unknown';
        const delta = typeof event.delta === 'string' ? event.delta : '';
        if (!delta || finalizedSegments.has(itemId)) {
          return;
        }
        const nextText = `${partialTexts.get(itemId) ?? ''}${delta}`.slice(0, 4_096);
        partialTexts.set(itemId, nextText);
        const revision = (segmentRevisions.get(itemId) ?? 0) + 1;
        segmentRevisions.set(itemId, revision);
        partialEventCount += 1;
        if (firstPartialAtMs === null) {
          firstPartialAtMs = nowMs();
        }
        emit({
          kind: 'partial',
          segmentId: itemId,
          revision,
          text: nextText,
        });
        return;
      }

      if (type === 'conversation.item.input_audio_transcription.completed') {
        const itemId = typeof event.item_id === 'string' ? event.item_id : 'unknown';
        if (finalizedSegments.has(itemId)) {
          return;
        }
        finalizedSegments.add(itemId);
        const transcript = typeof event.transcript === 'string' ? event.transcript : '';
        const revision = (segmentRevisions.get(itemId) ?? 0) + 1;
        segmentRevisions.set(itemId, revision);
        let language: string | undefined;
        if (Array.isArray(event.languages) && event.languages.length > 0) {
          const first = event.languages[0];
          if (
            first &&
            typeof first === 'object' &&
            typeof (first as { code?: unknown }).code === 'string'
          ) {
            language = (first as { code: string }).code;
          }
        } else if (typeof event.language === 'string') {
          language = event.language;
        }
        finalEventCount += 1;
        if (firstFinalAtMs === null) {
          firstFinalAtMs = nowMs();
        }
        emit({
          kind: 'final',
          segmentId: itemId,
          revision,
          text: transcript.slice(0, 4_096),
          language,
          usage: parseTranscriptionUsage(event.usage),
        });
      }
    });

    socket.on('error', () => {
      fail('TRANSCRIPTION_PROVIDER_UNAVAILABLE', 'network');
    });

    socket.on('close', () => {
      if (!settled) {
        fail('TRANSCRIPTION_PROVIDER_UNAVAILABLE', 'network');
        return;
      }
      forceClose('socket-close');
    });

    return sessionPromise;
  }
}

/**
 * Map OpenAI transcription.completed `usage` into a bounded internal shape.
 * Returns undefined when usage is absent or malformed (caller treats as unavailable).
 */
export function parseTranscriptionUsage(raw: unknown): TranscriptionProviderUsage | undefined {
  if (!raw || typeof raw !== 'object') {
    return undefined;
  }
  const usage = raw as Record<string, unknown>;
  if (usage.type === 'duration') {
    const seconds = usage.seconds;
    if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0) {
      return undefined;
    }
    const audioDurationMs = Math.round(seconds * 1000);
    if (!Number.isFinite(audioDurationMs) || audioDurationMs < 0) {
      return undefined;
    }
    return { type: 'duration', audioDurationMs };
  }
  if (usage.type === 'tokens' || usage.input_tokens !== undefined || usage.total_tokens !== undefined) {
    const asOptionalInt = (value: unknown): number | undefined =>
      typeof value === 'number' && Number.isFinite(value) && Number.isInteger(value) && value >= 0
        ? value
        : undefined;
    const inputTokens = asOptionalInt(usage.input_tokens);
    const outputTokens = asOptionalInt(usage.output_tokens);
    const totalTokens = asOptionalInt(usage.total_tokens);
    if (inputTokens === undefined && outputTokens === undefined && totalTokens === undefined) {
      return undefined;
    }
    return { type: 'tokens', inputTokens, outputTokens, totalTokens };
  }
  return undefined;
}

export type ProviderFailureCategory =
  | 'missing_configuration'
  | 'provider_auth'
  | 'unsupported_configuration'
  | 'empty_buffer'
  | 'rate_limited'
  | 'billing_quota'
  | 'network'
  | 'provider_unavailable';

export function classifyProviderError(errorObj: Record<string, unknown>): {
  readonly code: TranscriptionErrorCode;
  readonly category: ProviderFailureCategory;
} {
  const codeRaw = typeof errorObj.code === 'string' ? errorObj.code.toLowerCase() : '';
  const typeRaw = typeof errorObj.type === 'string' ? errorObj.type.toLowerCase() : '';
  const messageRaw = typeof errorObj.message === 'string' ? errorObj.message.toLowerCase() : '';

  if (
    messageRaw.includes('buffer is empty') ||
    messageRaw.includes('buffer too small') ||
    messageRaw.includes('0ms of audio') ||
    messageRaw.includes('0.00ms of audio') ||
    (codeRaw.includes('input_audio_buffer') &&
      (messageRaw.includes('empty') || messageRaw.includes('too small')))
  ) {
    return { code: 'TRANSCRIPTION_INCOMPLETE', category: 'empty_buffer' };
  }

  if (
    codeRaw.includes('invalid_api_key') ||
    codeRaw.includes('authentication') ||
    typeRaw.includes('auth') ||
    messageRaw.includes('incorrect api key') ||
    messageRaw.includes('invalid api key')
  ) {
    return { code: 'TRANSCRIPTION_PROVIDER_REJECTED', category: 'provider_auth' };
  }

  if (
    codeRaw.includes('credit_balance_exhausted') ||
    codeRaw.includes('insufficient_quota') ||
    typeRaw.includes('insufficient_quota') ||
    messageRaw.includes('no credits remaining') ||
    messageRaw.includes('insufficient quota') ||
    messageRaw.includes('exceeded your current quota')
  ) {
    return { code: 'TRANSCRIPTION_PROVIDER_REJECTED', category: 'billing_quota' };
  }

  if (codeRaw.includes('rate') || typeRaw.includes('rate') || messageRaw.includes('rate limit')) {
    return { code: 'TRANSCRIPTION_PROVIDER_UNAVAILABLE', category: 'rate_limited' };
  }

  if (
    codeRaw.includes('beta_api_shape_disabled') ||
    messageRaw.includes('not supported') ||
    messageRaw.includes('unsupported')
  ) {
    return { code: 'TRANSCRIPTION_PROVIDER_REJECTED', category: 'unsupported_configuration' };
  }

  if (codeRaw.includes('invalid_request') || typeRaw.includes('invalid_request')) {
    return { code: 'TRANSCRIPTION_INCOMPLETE', category: 'unsupported_configuration' };
  }

  return { code: 'TRANSCRIPTION_PROVIDER_UNAVAILABLE', category: 'provider_unavailable' };
}

function messageForProviderFailure(
  code: TranscriptionErrorCode,
  category: ProviderFailureCategory,
): string {
  switch (category) {
    case 'billing_quota':
      return 'OpenAI API credits are exhausted. Add credits in your OpenAI billing settings, then try Start listening again.';
    case 'provider_auth':
      return 'Transcription credentials were rejected. Check OPENAI_API_KEY on the API server.';
    case 'missing_configuration':
      return 'Transcription is not configured on the server. Set OPENAI_API_KEY in the API environment.';
    default:
      return safeTranscriptionErrorMessage(code);
  }
}

function createProviderError(
  code: TranscriptionErrorCode,
  recoverable: boolean,
  category: ProviderFailureCategory,
): Error & {
  code: TranscriptionErrorCode;
  recoverable: boolean;
  category: ProviderFailureCategory;
} {
  const error = new Error(messageForProviderFailure(code, category)) as Error & {
    code: TranscriptionErrorCode;
    recoverable: boolean;
    category: ProviderFailureCategory;
  };
  error.code = code;
  error.recoverable = recoverable;
  error.category = category;
  return error;
}

export function createOpenAiRealtimeTranscriptionProvider(
  config: OpenAiRealtimeTranscriptionConfig,
): LiveTranscriptionProvider {
  return new OpenAiRealtimeTranscriptionProvider(config);
}
