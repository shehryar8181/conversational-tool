import WebSocket from 'ws';

import {
  TRANSCRIPTION_SAMPLE_RATE_HZ,
  isRecoverableTranscriptionError,
  safeTranscriptionErrorMessage,
  type TranscriptionErrorCode,
} from '@project/realtime';

import type {
  LiveTranscriptionProvider,
  LiveTranscriptionProviderEvent,
  LiveTranscriptionSession,
  LiveTranscriptionSessionOptions,
} from './types.js';

export interface OpenAiRealtimeTranscriptionConfig {
  readonly apiKey: string;
  readonly realtimeUrl: string;
  readonly connectTimeoutMs: number;
  readonly maxPendingBytes: number;
  readonly commitSilenceMs: number;
  readonly webSocketFactory?: typeof WebSocket;
}

/**
 * Server-side OpenAI Realtime transcription adapter.
 * Credentials never leave the API process.
 *
 * URL: `wss://api.openai.com/v1/realtime?intent=transcription` (no `model` query param).
 * Session: `session.update` with `session.type: "transcription"`.
 */
export class OpenAiRealtimeTranscriptionProvider implements LiveTranscriptionProvider {
  readonly id = 'openai-realtime' as const;

  constructor(private readonly config: OpenAiRealtimeTranscriptionConfig) {}

  async createSession(options: LiveTranscriptionSessionOptions): Promise<LiveTranscriptionSession> {
    if (!this.config.apiKey) {
      throw createProviderError('TRANSCRIPTION_PROVIDER_REJECTED', false);
    }

    const WebSocketImpl = this.config.webSocketFactory ?? WebSocket;
    const usesServerVad = !options.model.includes('gpt-live-transcribe');
    const partialTexts = new Map<string, string>();
    const finalizedSegments = new Set<string>();
    const segmentRevisions = new Map<string, number>();

    let settled = false;
    let ready = false;
    let closed = false;
    let speechActive = false;
    let connectTimer: NodeJS.Timeout | null = null;
    let silenceTimer: NodeJS.Timeout | null = null;
    let resolveSession!: (session: LiveTranscriptionSession) => void;
    let rejectSession!: (error: Error) => void;

    const sessionPromise = new Promise<LiveTranscriptionSession>((resolve, reject) => {
      resolveSession = resolve;
      rejectSession = reject;
    });

    const socket = new WebSocketImpl(this.config.realtimeUrl, {
      headers: {
        Authorization: `Bearer ${this.config.apiKey}`,
        'OpenAI-Beta': 'realtime=v1',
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
      if (silenceTimer) {
        clearTimeout(silenceTimer);
        silenceTimer = null;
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

    const fail = (code: TranscriptionErrorCode): void => {
      const recoverable = isRecoverableTranscriptionError(code);
      emit({
        kind: 'error',
        code,
        message: safeTranscriptionErrorMessage(code),
        recoverable,
      });
      if (!settled) {
        settled = true;
        rejectSession(createProviderError(code, recoverable));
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
                    prefix_padding_ms: 300,
                    silence_duration_ms: 500,
                  }
                : null,
            },
          },
        },
      };
    };

    const scheduleSilenceCommit = (): void => {
      if (usesServerVad || closed) {
        return;
      }
      if (silenceTimer) {
        clearTimeout(silenceTimer);
      }
      silenceTimer = setTimeout(() => {
        if (!speechActive || closed) {
          return;
        }
        speechActive = false;
        sendJson({ type: 'input_audio_buffer.commit' });
      }, this.config.commitSilenceMs);
    };

    const session: LiveTranscriptionSession = {
      appendAudio: (pcm16le: Buffer): void => {
        if (closed || !ready || pcm16le.length === 0) {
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

        if (!usesServerVad) {
          let energy = 0;
          for (let i = 0; i + 1 < pcm16le.length; i += 2) {
            energy += Math.abs(pcm16le.readInt16LE(i));
          }
          const avg = energy / Math.max(1, pcm16le.length / 2);
          if (avg > 200) {
            speechActive = true;
          }
          if (speechActive) {
            scheduleSilenceCommit();
          }
        }
      },
      commit: (): void => {
        if (closed || !ready) {
          return;
        }
        speechActive = false;
        sendJson({ type: 'input_audio_buffer.commit' });
      },
      close: async (closeOptions?: { timeoutMs?: number }): Promise<void> => {
        if (closed) {
          return;
        }
        clearTimers();
        if (!usesServerVad && ready) {
          sendJson({ type: 'input_audio_buffer.commit' });
        }
        const timeoutMs = closeOptions?.timeoutMs ?? 5_000;
        await new Promise<void>((resolveClose) => {
          const timer = setTimeout(() => {
            forceClose('shutdown-timeout');
            resolveClose();
          }, timeoutMs);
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
    };

    connectTimer = setTimeout(() => {
      fail('TRANSCRIPTION_PROVIDER_TIMEOUT');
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
        const codeRaw = typeof errorObj.code === 'string' ? errorObj.code : '';
        if (codeRaw.includes('rate')) {
          fail('TRANSCRIPTION_PROVIDER_UNAVAILABLE');
        } else {
          fail('TRANSCRIPTION_PROVIDER_REJECTED');
        }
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
        emit({
          kind: 'final',
          segmentId: itemId,
          revision,
          text: transcript.slice(0, 4_096),
          language,
        });
      }
    });

    socket.on('error', () => {
      fail('TRANSCRIPTION_PROVIDER_UNAVAILABLE');
    });

    socket.on('close', () => {
      if (!settled) {
        fail('TRANSCRIPTION_PROVIDER_UNAVAILABLE');
        return;
      }
      forceClose('socket-close');
    });

    return sessionPromise;
  }
}

function createProviderError(
  code: TranscriptionErrorCode,
  recoverable: boolean,
): Error & {
  code: TranscriptionErrorCode;
  recoverable: boolean;
} {
  const error = new Error(safeTranscriptionErrorMessage(code)) as Error & {
    code: TranscriptionErrorCode;
    recoverable: boolean;
  };
  error.code = code;
  error.recoverable = recoverable;
  return error;
}

export function createOpenAiRealtimeTranscriptionProvider(
  config: OpenAiRealtimeTranscriptionConfig,
): LiveTranscriptionProvider {
  return new OpenAiRealtimeTranscriptionProvider(config);
}
