import { createHash, randomUUID } from 'node:crypto';

import type { WebSocket } from 'ws';

import {
  createOpenAiRealtimeTranscriptionProvider,
  normalizeTranscriptionProviderUsage,
  type LiveTranscriptionProvider,
  type LiveTranscriptionSession,
} from '@project/ai';
import type { TranscriptionConfig } from '@project/config';
import type { ModelRouter } from '@project/models';
import {
  TRANSCRIPTION_AUDIO_ENCODING,
  TRANSCRIPTION_CHANNEL_COUNT,
  TRANSCRIPTION_MAX_AUDIO_BYTES,
  TRANSCRIPTION_SAMPLE_RATE_HZ,
  createTranscriptFinalMessage,
  createTranscriptPartialMessage,
  createTranscriptionErrorMessage,
  createTranscriptionReadyMessage,
  createTranscriptionStoppedMessage,
  decodeAudioBase64,
  serializeRealtimeMessage,
  type AudioChunkMessage,
  type TranscriptionStartMessage,
  type TranscriptionStopMessage,
} from '@project/realtime';
import type { Logger } from '@project/telemetry';

import { isApiError } from '../../errors/api-error.js';
import type { QuotaAdmissionService } from '../entitlements/quota-admission-service.js';
import type { UsageMeteringService } from '../usage/usage-metering-service.js';
import type { RegisteredRealtimeConnection } from './connection-registry.js';
import {
  TranscriptionStreamRegistry,
  type TranscriptionStreamEntry,
} from './transcription-stream-registry.js';

export interface TranscriptionHandlerDeps {
  readonly config: TranscriptionConfig;
  readonly logger: Logger;
  readonly streams: TranscriptionStreamRegistry;
  readonly providerFactory?: () => LiveTranscriptionProvider | null;
  readonly usageMetering?: UsageMeteringService;
  readonly quotaAdmission?: QuotaAdmissionService;
  /** M41 — resolve realtime transcription model before session start. */
  readonly modelRouter?: ModelRouter;
  readonly onFinalTranscript?: (
    socket: WebSocket,
    connection: RegisteredRealtimeConnection,
    final: {
      streamId: string;
      segmentId: string;
      text: string;
      language?: string;
    },
  ) => void;
  readonly onStreamStopped?: (streamId: string) => void;
}

/** Deterministic UUID for one transcription.completed segment (idempotent metering). */
export function transcriptionUsageAttemptId(streamId: string, segmentId: string): string {
  const hex = createHash('sha256').update(`tx:${streamId}:${segmentId}`).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

function buildTranscriptionUsageEvent(options: {
  readonly userId: string;
  readonly streamId: string;
  readonly segmentId: string;
  readonly model: string;
  readonly usage: Parameters<typeof normalizeTranscriptionProviderUsage>[0];
  readonly outcome: 'succeeded' | 'incomplete';
  readonly attemptId?: string;
}) {
  const completedAt = new Date();
  const startedAt = new Date(completedAt.getTime() - 1);
  return {
    attemptId:
      options.attemptId ?? transcriptionUsageAttemptId(options.streamId, options.segmentId),
    correlationId: options.streamId.slice(0, 128),
    userId: options.userId,
    feature: 'realtime_transcription' as const,
    operation: 'transcription' as const,
    provider: 'openai-realtime' as const,
    model: options.model,
    providerRequestId: options.segmentId.slice(0, 191),
    outcome: options.outcome,
    usage: normalizeTranscriptionProviderUsage(options.usage),
    startedAt,
    completedAt,
  };
}

function sendJson(
  socket: WebSocket,
  message: Parameters<typeof serializeRealtimeMessage>[0],
): void {
  if (socket.readyState !== socket.OPEN) {
    return;
  }
  try {
    socket.send(serializeRealtimeMessage(message));
  } catch {
    // Ignore serialize/send failures.
  }
}

function createProvider(deps: TranscriptionHandlerDeps): LiveTranscriptionProvider | null {
  if (deps.providerFactory) {
    return deps.providerFactory();
  }
  if (!deps.config.enabled || !deps.config.openaiApiKey) {
    return null;
  }
  return createOpenAiRealtimeTranscriptionProvider({
    apiKey: deps.config.openaiApiKey,
    realtimeUrl: deps.config.openaiRealtimeUrl,
    connectTimeoutMs: deps.config.providerConnectTimeoutMs,
    maxPendingBytes: deps.config.maxPendingProviderBytes,
    commitSilenceMs: deps.config.commitSilenceMs,
  });
}

/** Resolve M41 transcription model; fall back to env config when router is absent. */
function resolveTranscriptionModel(deps: TranscriptionHandlerDeps): string {
  if (!deps.modelRouter) {
    return deps.config.model;
  }
  try {
    return deps.modelRouter.resolve({ operation: 'realtime_transcription' }).selected
      .providerFacingId;
  } catch {
    return deps.config.model;
  }
}

export async function handleTranscriptionStart(
  socket: WebSocket,
  connection: RegisteredRealtimeConnection,
  message: TranscriptionStartMessage,
  deps: TranscriptionHandlerDeps,
): Promise<void> {
  const { config, logger, streams } = deps;

  if (!config.enabled) {
    sendJson(
      socket,
      createTranscriptionErrorMessage('TRANSCRIPTION_PROVIDER_UNAVAILABLE', {
        streamId: message.payload.streamId,
        recoverable: true,
      }),
    );
    return;
  }

  if (streams.getByConnection(connection.connectionId)) {
    sendJson(
      socket,
      createTranscriptionErrorMessage('TRANSCRIPTION_ALREADY_ACTIVE', {
        streamId: message.payload.streamId,
      }),
    );
    return;
  }

  const capacity = streams.canAccept(connection.userId);
  if (!capacity.ok) {
    logger.info('transcription-concurrency-limit', {
      connectionId: connection.connectionId,
      reason: capacity.reason,
    });
    sendJson(
      socket,
      createTranscriptionErrorMessage('TRANSCRIPTION_CONCURRENCY_LIMIT', {
        streamId: message.payload.streamId,
      }),
    );
    return;
  }

  const format = message.payload.audioFormat;
  if (
    format.encoding !== TRANSCRIPTION_AUDIO_ENCODING ||
    format.sampleRateHz !== TRANSCRIPTION_SAMPLE_RATE_HZ ||
    format.channelCount !== TRANSCRIPTION_CHANNEL_COUNT
  ) {
    sendJson(
      socket,
      createTranscriptionErrorMessage('TRANSCRIPTION_INVALID_FORMAT', {
        streamId: message.payload.streamId,
      }),
    );
    return;
  }

  const provider = createProvider(deps);
  if (!provider) {
    const missingKey = !config.openaiApiKey;
    logger.warn('transcription-provider-unavailable', {
      connectionId: connection.connectionId,
      category: missingKey ? 'missing_configuration' : 'disabled',
      enabled: config.enabled,
      providerConfigured: Boolean(config.openaiApiKey),
    });
    sendJson(
      socket,
      createTranscriptionErrorMessage(
        missingKey ? 'TRANSCRIPTION_PROVIDER_REJECTED' : 'TRANSCRIPTION_PROVIDER_UNAVAILABLE',
        {
          streamId: message.payload.streamId,
          message: missingKey
            ? 'Transcription is not configured on the server. Set OPENAI_API_KEY in the API environment.'
            : undefined,
          recoverable: !missingKey,
        },
      ),
    );
    return;
  }

  let entry: TranscriptionStreamEntry;
  try {
    entry = streams.register({
      streamId: message.payload.streamId,
      connectionId: connection.connectionId,
      userId: connection.userId,
      audioFormat: format,
      languageHint: message.payload.languageHint,
    });
  } catch {
    sendJson(
      socket,
      createTranscriptionErrorMessage('TRANSCRIPTION_ALREADY_ACTIVE', {
        streamId: message.payload.streamId,
      }),
    );
    return;
  }

  logger.info('transcription-requested', {
    connectionId: connection.connectionId,
    streamId: entry.streamId,
  });

  entry.durationTimer = setTimeout(() => {
    void (async () => {
      const current = streams.get(entry.streamId);
      if (!current || current.cleanedUp) {
        return;
      }
      logger.info('transcription-duration-limit', {
        connectionId: connection.connectionId,
        streamId: entry.streamId,
      });
      sendJson(
        socket,
        createTranscriptionStoppedMessage({
          streamId: entry.streamId,
          reason: 'duration-limit',
          incomplete: true,
        }),
      );
      await streams.cleanup(entry.streamId);
    })();
  }, config.maxStreamDurationMs);

  try {
    const sessionAttemptId = randomUUID();
    entry.quotaAttemptId = sessionAttemptId;
    if (deps.quotaAdmission) {
      try {
        await deps.quotaAdmission.admit({
          userId: connection.userId,
          feature: 'realtime_transcription',
          operation: 'transcription',
          attemptId: sessionAttemptId,
        });
      } catch (error) {
        if (isApiError(error)) {
          const code =
            error.code === 'QUOTA_EXCEEDED'
              ? 'TRANSCRIPTION_QUOTA_EXCEEDED'
              : error.code === 'ENTITLEMENT_DENIED'
                ? 'TRANSCRIPTION_FORBIDDEN'
                : 'TRANSCRIPTION_INTERNAL_ERROR';
          sendJson(
            socket,
            createTranscriptionErrorMessage(code, {
              streamId: entry.streamId,
              message: error.message,
              recoverable: false,
            }),
          );
          await streams.cleanup(entry.streamId);
          return;
        }
        throw error;
      }
    }

    const transcriptionModel = resolveTranscriptionModel(deps);
    entry.selectedModel = transcriptionModel;
    const providerSession = await provider.createSession({
      model: transcriptionModel,
      languageHint: message.payload.languageHint,
      onEvent: (event) => {
        const current = streams.get(entry.streamId);
        if (!current || current.cleanedUp) {
          return;
        }
        if (event.kind === 'partial') {
          const diagnostics = current.providerSession?.getDiagnostics?.();
          if (diagnostics?.partialEventCount === 1) {
            logger.info('transcription-latency-stage', {
              connectionId: connection.connectionId,
              streamId: entry.streamId,
              stage: 'first_partial',
              msToFirstAppend: diagnostics.msToFirstAppend ?? null,
              msToFirstPartial: diagnostics.msToFirstPartial ?? null,
            });
          }
          sendJson(
            socket,
            createTranscriptPartialMessage({
              streamId: entry.streamId,
              segmentId: event.segmentId,
              revision: event.revision,
              text: event.text,
              language: event.language,
            }),
          );
          return;
        }
        if (event.kind === 'final') {
          const diagnostics = current.providerSession?.getDiagnostics?.();
          if (diagnostics?.finalEventCount === 1) {
            logger.info('transcription-latency-stage', {
              connectionId: connection.connectionId,
              streamId: entry.streamId,
              stage: 'first_final',
              msToFirstAppend: diagnostics.msToFirstAppend ?? null,
              msToFirstPartial: diagnostics.msToFirstPartial ?? null,
              msToFirstFinal: diagnostics.msToFirstFinal ?? null,
            });
          }
          if (deps.usageMetering) {
            // Per-segment measurement (M37). Session request quota uses entry.quotaAttemptId.
            const usageEvent = buildTranscriptionUsageEvent({
              userId: connection.userId,
              streamId: entry.streamId,
              segmentId: event.segmentId,
              model: current.selectedModel ?? transcriptionModel,
              usage: event.usage,
              outcome: 'succeeded',
            });
            void deps.usageMetering.record(usageEvent);
          }
          sendJson(
            socket,
            createTranscriptFinalMessage({
              streamId: entry.streamId,
              segmentId: event.segmentId,
              revision: event.revision,
              text: event.text,
              language: event.language,
            }),
          );
          deps.onFinalTranscript?.(socket, connection, {
            streamId: entry.streamId,
            segmentId: event.segmentId,
            text: event.text,
            language: event.language,
          });
          return;
        }
        if (event.kind === 'error') {
          // While stopping/finalizing, prefer a clean stopped state over a scary provider error.
          if (current.state === 'stopping') {
            logger.warn('transcription-finalize-soft-error', {
              connectionId: connection.connectionId,
              streamId: entry.streamId,
              code: event.code,
            });
            return;
          }
          logger.warn('transcription-provider-stream-error', {
            connectionId: connection.connectionId,
            streamId: entry.streamId,
            code: event.code,
          });
          sendJson(
            socket,
            createTranscriptionErrorMessage(event.code, {
              streamId: entry.streamId,
              message: event.message,
              recoverable: event.recoverable,
            }),
          );
          void streams.cleanup(entry.streamId);
        }
      },
    });

    if (entry.cleanedUp) {
      await providerSession.close({ timeoutMs: config.providerShutdownTimeoutMs });
      return;
    }

    streams.markReady(entry.streamId, providerSession);
    logger.info('transcription-stream-ready', {
      connectionId: connection.connectionId,
      streamId: entry.streamId,
    });
    sendJson(
      socket,
      createTranscriptionReadyMessage({
        streamId: entry.streamId,
        connectionId: connection.connectionId,
        audioFormat: format,
      }),
    );
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code: unknown }).code)
        : 'TRANSCRIPTION_PROVIDER_UNAVAILABLE';
    const category =
      error && typeof error === 'object' && 'category' in error
        ? String((error as { category: unknown }).category)
        : 'provider_unavailable';
    const providerCode =
      error && typeof error === 'object' && 'providerCode' in error
        ? String((error as { providerCode: unknown }).providerCode)
        : undefined;
    const providerType =
      error && typeof error === 'object' && 'providerType' in error
        ? String((error as { providerType: unknown }).providerType)
        : undefined;
    const mapped =
      code === 'TRANSCRIPTION_PROVIDER_TIMEOUT'
        ? 'TRANSCRIPTION_PROVIDER_TIMEOUT'
        : code === 'TRANSCRIPTION_PROVIDER_REJECTED'
          ? 'TRANSCRIPTION_PROVIDER_REJECTED'
          : 'TRANSCRIPTION_PROVIDER_UNAVAILABLE';
    logger.warn('transcription-provider-init-failed', {
      connectionId: connection.connectionId,
      streamId: entry.streamId,
      code: mapped,
      category,
      providerCode: providerCode ?? null,
      providerType: providerType ?? null,
    });
    sendJson(
      socket,
      createTranscriptionErrorMessage(mapped, {
        streamId: entry.streamId,
        message: error instanceof Error ? error.message : undefined,
        recoverable: mapped !== 'TRANSCRIPTION_PROVIDER_REJECTED',
      }),
    );
    await streams.cleanup(entry.streamId);
  }
}

export function handleAudioChunk(
  socket: WebSocket,
  connection: RegisteredRealtimeConnection,
  message: AudioChunkMessage,
  deps: TranscriptionHandlerDeps,
): void {
  const { streams } = deps;
  const entry = streams.get(message.payload.streamId);

  if (!entry || entry.connectionId !== connection.connectionId) {
    sendJson(
      socket,
      createTranscriptionErrorMessage('TRANSCRIPTION_STREAM_NOT_FOUND', {
        streamId: message.payload.streamId,
      }),
    );
    return;
  }

  if (entry.state !== 'ready' || !entry.providerSession) {
    sendJson(
      socket,
      createTranscriptionErrorMessage('TRANSCRIPTION_NOT_READY', {
        streamId: message.payload.streamId,
        recoverable: true,
      }),
    );
    return;
  }

  if (
    message.payload.encoding !== entry.audioFormat.encoding ||
    message.payload.sampleRateHz !== entry.audioFormat.sampleRateHz ||
    message.payload.channelCount !== entry.audioFormat.channelCount
  ) {
    sendJson(
      socket,
      createTranscriptionErrorMessage('TRANSCRIPTION_INVALID_FORMAT', {
        streamId: message.payload.streamId,
      }),
    );
    void streams.cleanup(entry.streamId);
    return;
  }

  const decoded = decodeAudioBase64(message.payload.audioBase64, TRANSCRIPTION_MAX_AUDIO_BYTES);
  if (!decoded.ok) {
    sendJson(
      socket,
      createTranscriptionErrorMessage(
        decoded.code === 'TRANSCRIPTION_AUDIO_TOO_LARGE'
          ? 'TRANSCRIPTION_AUDIO_TOO_LARGE'
          : 'TRANSCRIPTION_INVALID_FORMAT',
        { streamId: message.payload.streamId },
      ),
    );
    void streams.cleanup(entry.streamId);
    return;
  }

  const recorded = streams.recordChunk(
    entry.streamId,
    message.payload.sequence,
    decoded.bytes.length,
  );
  if (!recorded.ok) {
    const reason =
      recorded.reason === 'sequence'
        ? 'TRANSCRIPTION_INVALID_SEQUENCE'
        : recorded.reason === 'rate'
          ? 'TRANSCRIPTION_RATE_LIMITED'
          : recorded.reason === 'bytes'
            ? 'TRANSCRIPTION_DURATION_EXCEEDED'
            : 'TRANSCRIPTION_NOT_READY';
    sendJson(
      socket,
      createTranscriptionErrorMessage(reason, { streamId: message.payload.streamId }),
    );
    void streams.cleanup(entry.streamId);
    return;
  }

  try {
    const commitCountBefore = entry.providerSession.getDiagnostics?.()?.commitCount ?? 0;
    entry.providerSession.appendAudio(decoded.bytes);
    const diagnostics = entry.providerSession.getDiagnostics?.();
    if (diagnostics && (diagnostics.commitCount ?? 0) > commitCountBefore) {
      deps.logger.info('transcription-latency-stage', {
        connectionId: connection.connectionId,
        streamId: entry.streamId,
        stage: 'speech_end_commit',
        reason: diagnostics.lastCommitReason ?? null,
        msSinceSpeechEndAtCommit: diagnostics.msSinceSpeechEndAtCommit ?? null,
        commitCount: diagnostics.commitCount ?? null,
      });
    }
    if (entry.expectedSequence === 1 || entry.expectedSequence % 50 === 0) {
      deps.logger.info('transcription-audio-progress', {
        connectionId: connection.connectionId,
        streamId: entry.streamId,
        chunksAccepted: entry.expectedSequence,
        audioBytesReceived: entry.audioBytesReceived,
        commitCount: diagnostics?.commitCount ?? null,
      });
    }
  } catch {
    sendJson(
      socket,
      createTranscriptionErrorMessage('TRANSCRIPTION_INTERNAL_ERROR', {
        streamId: message.payload.streamId,
      }),
    );
    void streams.cleanup(entry.streamId);
  }
}

export async function handleTranscriptionStop(
  socket: WebSocket,
  connection: RegisteredRealtimeConnection,
  message: TranscriptionStopMessage,
  deps: TranscriptionHandlerDeps,
): Promise<void> {
  const { streams, logger, config } = deps;
  const entry = streams.get(message.payload.streamId);
  if (!entry || entry.connectionId !== connection.connectionId) {
    // Idempotent: repeated stop after cleanup is a no-op (not a provider/auth failure).
    logger.info('transcription-stop-ignored-missing', {
      connectionId: connection.connectionId,
      streamId: message.payload.streamId,
    });
    return;
  }

  if (entry.state === 'stopping' || entry.state === 'stopped') {
    // Idempotent stop: a finalize is already in progress or finished.
    logger.info('transcription-stop-ignored-duplicate', {
      connectionId: connection.connectionId,
      streamId: entry.streamId,
      state: entry.state,
    });
    return;
  }

  streams.markStopping(entry.streamId);
  const provider: LiveTranscriptionSession | null = entry.providerSession;
  let incomplete = false;
  if (provider) {
    try {
      // close() commits only when uncommitted audio remains, then waits for finals.
      await provider.close({ timeoutMs: config.providerShutdownTimeoutMs });
      const diagnostics = provider.getDiagnostics?.();
      logger.info('transcription-provider-finalize', {
        connectionId: connection.connectionId,
        streamId: entry.streamId,
        appendCount: diagnostics?.appendCount ?? null,
        appendBytes: diagnostics?.appendBytes ?? null,
        commitCount: diagnostics?.commitCount ?? null,
        uncommittedBytes: diagnostics?.uncommittedBytes ?? null,
        partialEventCount: diagnostics?.partialEventCount ?? null,
        finalEventCount: diagnostics?.finalEventCount ?? null,
      });
      incomplete = Boolean(
        diagnostics && diagnostics.finalEventCount === 0 && entry.audioBytesReceived > 0,
      );
    } catch {
      incomplete = true;
    }
    entry.providerSession = null;
  }

  logger.info('transcription-stopped', {
    connectionId: connection.connectionId,
    streamId: entry.streamId,
    chunksAccepted: entry.expectedSequence,
    audioBytesReceived: entry.audioBytesReceived,
    incomplete,
  });

  if (deps.quotaAdmission && entry.quotaAttemptId) {
    void deps.quotaAdmission.finalizeFromUsageEvent({
      attemptId: entry.quotaAttemptId,
      correlationId: entry.streamId.slice(0, 128),
      userId: entry.userId,
      feature: 'realtime_transcription',
      operation: 'transcription',
      provider: 'openai-realtime',
      model: entry.selectedModel ?? config.model,
      outcome: incomplete ? 'incomplete' : 'succeeded',
      // Session request quota is request-attempt based; segment events carry token/duration detail.
      usage: { measurementSource: 'unavailable' },
      startedAt: entry.startedAt,
      completedAt: new Date(),
    });
  }

  sendJson(
    socket,
    createTranscriptionStoppedMessage({
      streamId: entry.streamId,
      requestId: message.payload.requestId,
      reason: 'client-stop',
      incomplete,
    }),
  );
  deps.onStreamStopped?.(entry.streamId);
  await streams.cleanup(entry.streamId);
}

export async function cleanupConnectionTranscription(
  connectionId: string,
  deps: TranscriptionHandlerDeps,
  reason: 'session-invalid' | 'shutdown' | 'socket-close' = 'socket-close',
): Promise<void> {
  const entry = deps.streams.getByConnection(connectionId);
  if (!entry) {
    return;
  }
  deps.logger.info('transcription-connection-cleanup', {
    connectionId,
    streamId: entry.streamId,
    reason,
  });
  await deps.streams.cleanup(entry.streamId);
}
