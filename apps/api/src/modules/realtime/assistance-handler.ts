import { createHash, randomUUID } from 'node:crypto';

import type { ConversationAssistanceService, UserProfileFacts } from '@project/ai';
import {
  isAiProviderError,
  isAssistanceServiceError,
  isUnrelatedNewQuestion,
  runWithAiUsageAttributionAsync,
} from '@project/ai';
import type { AssistanceConfig } from '@project/config';
import {
  ASSISTANCE_MAX_SOURCE_QUESTION_LENGTH,
  createAssistanceErrorMessage,
  createAssistanceSkippedMessage,
  createAssistanceStatusMessage,
  createAssistanceSuggestionDeltaMessage,
  createAssistanceSuggestionMessage,
  serializeRealtimeMessage,
  type AssistanceConfigureMessage,
  type AssistanceErrorCode,
  type AssistanceRequestMessage,
} from '@project/realtime';
import type { Logger } from '@project/telemetry';
import type { WebSocket } from 'ws';

import { isApiError } from '../../errors/api-error.js';

import type { AssistanceContextRegistry } from './assistance-context.js';
import type { RegisteredRealtimeConnection } from './connection-registry.js';
import type { TranscriptionStreamRegistry } from './transcription-stream-registry.js';

export interface AssistanceHandlerDeps {
  readonly config: AssistanceConfig;
  readonly logger: Logger;
  readonly streams: TranscriptionStreamRegistry;
  readonly assistance: AssistanceContextRegistry;
  readonly assistanceServiceFactory: () => ConversationAssistanceService | null;
  /**
   * Optional M19 profile loader. Must use authenticated userId only.
   * Return null when personalization is off/missing. Throw to fail closed (no stale data).
   */
  readonly loadProfileFacts?: (userId: string) => Promise<UserProfileFacts | null>;
  /**
   * Optional M52 product analytics hook after a successful suggestion.
   * Must never throw into the assistance path.
   */
  readonly recordProductFeatureUse?: (input: {
    readonly userId: string;
    readonly conversationMode: string;
    readonly outputLanguage?: string;
  }) => void;
}

function traceHash(value: string): string {
  return createHash('sha256').update(value).digest('hex').slice(0, 12);
}

function send(socket: WebSocket, message: Parameters<typeof serializeRealtimeMessage>[0]): void {
  if (socket.readyState !== socket.OPEN) {
    return;
  }
  socket.send(serializeRealtimeMessage(message));
}

export function handleAssistanceConfigure(
  socket: WebSocket,
  connection: RegisteredRealtimeConnection,
  message: AssistanceConfigureMessage,
  deps: AssistanceHandlerDeps,
): void {
  const { streams, assistance, logger } = deps;
  const stream = streams.get(message.payload.streamId);
  if (!stream || stream.connectionId !== connection.connectionId) {
    send(
      socket,
      createAssistanceErrorMessage('ASSISTANCE_STREAM_NOT_FOUND', {
        streamId: message.payload.streamId,
      }),
    );
    return;
  }

  assistance.ensure(stream.streamId, connection.connectionId, connection.userId);
  const updated = assistance.applyConfigure(stream.streamId, message.payload);
  if (!updated) {
    send(
      socket,
      createAssistanceErrorMessage('ASSISTANCE_INVALID_SETTINGS', {
        streamId: message.payload.streamId,
      }),
    );
    return;
  }

  logger.info('assistance-configured', {
    connectionId: connection.connectionId,
    streamId: stream.streamId,
    automaticEnabled: updated.settings.automaticEnabled,
    conversationMode: updated.settings.conversationMode,
    responseStyle: updated.settings.responseStyle,
  });

  send(
    socket,
    createAssistanceStatusMessage({
      streamId: stream.streamId,
      phase: 'idle',
    }),
  );
}

export function handleAssistanceRequest(
  socket: WebSocket,
  connection: RegisteredRealtimeConnection,
  message: AssistanceRequestMessage,
  deps: AssistanceHandlerDeps,
): void {
  // Manual requests supersede in-flight automatic work for the same stream.
  deps.assistance.abortActiveGeneration(message.payload.streamId);
  void runAssistanceGeneration({
    socket,
    connection,
    streamId: message.payload.streamId,
    requestId: message.payload.requestId,
    automatic: false,
    instruction: message.payload.instruction,
    deps,
  });
}

export function onAssistanceTranscriptFinal(
  socket: WebSocket,
  connection: RegisteredRealtimeConnection,
  input: {
    streamId: string;
    segmentId: string;
    text: string;
    language?: string;
  },
  deps: AssistanceHandlerDeps,
): void {
  const { assistance, config, logger } = deps;
  const stream = deps.streams.get(input.streamId);
  if (!stream || stream.connectionId !== connection.connectionId) {
    return;
  }

  const ctx = assistance.ensure(stream.streamId, connection.connectionId, connection.userId);
  assistance.appendFinalSegment(stream.streamId, {
    segmentId: input.segmentId,
    text: input.text,
    language: input.language,
    finalizedAtMs: Date.now(),
  });

  if (!ctx.settings.automaticEnabled || !ctx.settings.disclosureAcknowledged) {
    logger.info('assistance-auto-inactive', {
      connectionId: connection.connectionId,
      streamId: input.streamId,
      automaticEnabled: ctx.settings.automaticEnabled,
      disclosureAcknowledged: ctx.settings.disclosureAcknowledged,
    });
    return;
  }
  if (ctx.evaluatedSegmentIds.has(input.segmentId)) {
    return;
  }

  // Related speech during a pending incomplete turn cancels the continuation timer
  // and reassesses the merged chronological context.
  assistance.clearContinuationTimer(input.streamId);
  if (ctx.pendingTurn) {
    const previousQuestion = ctx.pendingTurn.provisionalQuestionText;
    if (isUnrelatedNewQuestion(previousQuestion, input.text)) {
      logger.info('assistance-turn-boundary', {
        connectionId: connection.connectionId,
        streamId: input.streamId,
        previousChars: previousQuestion.length,
        nextChars: input.text.trim().length,
        unrelated: true,
      });
      assistance.clearPendingTurn(input.streamId, true);
    } else {
      assistance.beginPendingTurn(input.streamId, {
        segmentId: input.segmentId,
        provisionalQuestionText: input.text.trim(),
      });
    }
  }

  scheduleAutomaticAssistance({
    socket,
    connection,
    streamId: input.streamId,
    segmentId: input.segmentId,
    delayMs: config.autoDebounceMs,
    deps,
  });
}

function scheduleAutomaticAssistance(options: {
  socket: WebSocket;
  connection: RegisteredRealtimeConnection;
  streamId: string;
  segmentId: string;
  delayMs: number;
  deps: AssistanceHandlerDeps;
}): void {
  const { socket, connection, streamId, segmentId, delayMs, deps } = options;
  const { assistance, config, logger } = deps;
  const ctx = assistance.get(streamId);
  if (!ctx) {
    return;
  }

  ctx.pendingAutoSegmentId = segmentId;
  if (ctx.debounceTimer) {
    clearTimeout(ctx.debounceTimer);
  }
  ctx.debounceTimer = setTimeout(
    () => {
      ctx.debounceTimer = null;
      const active = assistance.get(streamId);
      if (!active) {
        return;
      }
      const pendingSegmentId = active.pendingAutoSegmentId;
      active.pendingAutoSegmentId = null;
      if (!pendingSegmentId || active.evaluatedSegmentIds.has(pendingSegmentId)) {
        return;
      }
      if (!active.settings.automaticEnabled || !active.settings.disclosureAcknowledged) {
        logger.info('assistance-auto-inactive', {
          connectionId: connection.connectionId,
          streamId,
          automaticEnabled: active.settings.automaticEnabled,
          disclosureAcknowledged: active.settings.disclosureAcknowledged,
        });
        return;
      }

      const remainingCooldownMs =
        config.autoCooldownMs - (Date.now() - active.lastAutoCompletedAtMs);
      if (remainingCooldownMs > 0) {
        logger.info('assistance-auto-cooldown', {
          connectionId: connection.connectionId,
          streamId,
          retryInMs: remainingCooldownMs,
        });
        // Do not drop the eligible segment — retry after the remaining cooldown.
        scheduleAutomaticAssistance({
          socket,
          connection,
          streamId,
          segmentId: pendingSegmentId,
          delayMs: remainingCooldownMs,
          deps,
        });
        return;
      }

      void runAssistanceGeneration({
        socket,
        connection,
        streamId,
        requestId: randomUUID(),
        automatic: true,
        focusSegmentId: pendingSegmentId,
        deps,
      });
    },
    Math.max(0, delayMs),
  );
}

export function cleanupConnectionAssistance(
  connectionId: string,
  deps: Pick<AssistanceHandlerDeps, 'assistance' | 'logger'>,
): void {
  deps.assistance.clearByConnection(connectionId);
  deps.logger.info('assistance-connection-cleanup', { connectionId });
}

export function cleanupStreamAssistance(
  streamId: string,
  deps: Pick<AssistanceHandlerDeps, 'assistance' | 'logger'>,
): void {
  deps.assistance.clear(streamId);
  deps.logger.info('assistance-stream-cleanup', { streamId });
}

async function runAssistanceGeneration(options: {
  socket: WebSocket;
  connection: RegisteredRealtimeConnection;
  streamId: string;
  requestId: string;
  automatic: boolean;
  focusSegmentId?: string;
  /** Manual-only explicit instruction (M34 meeting notes). */
  instruction?: string;
  deps: AssistanceHandlerDeps;
}): Promise<void> {
  const { socket, connection, streamId, requestId, automatic, focusSegmentId, instruction, deps } =
    options;
  const { config, assistance, streams, logger, assistanceServiceFactory } = deps;

  const stream = streams.get(streamId);
  if (!stream || stream.connectionId !== connection.connectionId) {
    send(
      socket,
      createAssistanceErrorMessage('ASSISTANCE_STREAM_NOT_FOUND', {
        streamId,
        requestId,
      }),
    );
    return;
  }

  if (!config.enabled) {
    send(
      socket,
      createAssistanceErrorMessage('ASSISTANCE_NOT_CONFIGURED', {
        streamId,
        requestId,
      }),
    );
    return;
  }

  const service = assistanceServiceFactory();
  if (!service) {
    send(
      socket,
      createAssistanceErrorMessage('ASSISTANCE_NOT_CONFIGURED', {
        streamId,
        requestId,
        message: 'Assistance is not configured on the server. Set OPENAI_API_KEY and OPENAI_MODEL.',
      }),
    );
    return;
  }

  const ctx = assistance.ensure(streamId, connection.connectionId, connection.userId);
  if (ctx.segments.length === 0) {
    send(
      socket,
      createAssistanceErrorMessage('ASSISTANCE_INSUFFICIENT_CONTEXT', {
        streamId,
        requestId,
      }),
    );
    return;
  }

  const controller = assistance.beginGeneration(streamId, requestId);
  if (!controller) {
    // Automatic: keep the newest pending segment and retry after the active request ends.
    // Do not surface concurrency as a fatal assistance error that blocks listening.
    if (automatic && focusSegmentId) {
      ctx.pendingAutoSegmentId = focusSegmentId;
      logger.info('assistance-auto-deferred', {
        connectionId: connection.connectionId,
        streamId,
        requestId,
      });
      return;
    }
    const code: AssistanceErrorCode =
      ctx.activeRequestId !== null ? 'ASSISTANCE_CONCURRENCY_LIMIT' : 'ASSISTANCE_RATE_LIMITED';
    send(
      socket,
      createAssistanceErrorMessage(code, {
        streamId,
        requestId,
      }),
    );
    return;
  }

  const generationSeq = ctx.generationSeq;
  logger.info(automatic ? 'assistance-auto-started' : 'assistance-manual-started', {
    connectionId: connection.connectionId,
    streamId,
    requestId,
    segmentCount: ctx.segments.length,
  });

  const started = Date.now();
  let phaseStartedAt = started;
  let detectionMs: number | null = null;
  let firstDeltaMs: number | null = null;
  let deltaSequence = 0;
  try {
    // Resolve profile once per generation (immutable snapshot). Never accept client-supplied profile.
    let profileFacts: UserProfileFacts | null = null;
    if (deps.loadProfileFacts) {
      try {
        profileFacts = await deps.loadProfileFacts(connection.userId);
      } catch {
        logger.warn('assistance-profile-load-failed', {
          connectionId: connection.connectionId,
          streamId,
          requestId,
        });
        send(
          socket,
          createAssistanceErrorMessage('ASSISTANCE_INTERNAL_ERROR', {
            streamId,
            requestId,
            message:
              'Unable to load profile personalization. Try again or disable personalization.',
          }),
        );
        assistance.endGeneration(streamId, requestId);
        return;
      }
    }

    const latestSegmentId = ctx.segments[ctx.segments.length - 1]?.segmentId;
    const currentTurnSegmentIds =
      ctx.pendingTurn?.segmentIds ??
      (focusSegmentId ? [focusSegmentId] : latestSegmentId ? [latestSegmentId] : undefined);
    const result = await runWithAiUsageAttributionAsync(
      {
        userId: connection.userId,
        feature: 'answer_generation',
        operation: 'text_generation',
        correlationId: requestId,
        sessionId: null,
        deviceId: null,
      },
      () =>
        service.generate({
      requestId,
      automatic,
      conversationMode: ctx.settings.conversationMode,
      responseStyle: ctx.settings.responseStyle,
      outputLanguage: ctx.settings.outputLanguage,
      segments: [...ctx.segments],
      currentTurnSegmentIds,
      instruction: automatic ? undefined : instruction,
      profileFacts,
      screenContextSummary: ctx.settings.screenContextSummary,
      abortSignal: controller.signal,
      onPhase: (phase) => {
        if (ctx.generationSeq !== generationSeq || streams.get(streamId)?.cleanedUp) {
          return;
        }
        if (phase === 'generating' && detectionMs === null) {
          detectionMs = Date.now() - phaseStartedAt;
          logger.info('assistance-latency-stage', {
            connectionId: connection.connectionId,
            streamId,
            requestId,
            stage: 'detection_complete',
            durationMs: detectionMs,
          });
          phaseStartedAt = Date.now();
        }
        send(
          socket,
          createAssistanceStatusMessage({
            streamId,
            requestId,
            phase,
          }),
        );
      },
      onAnswerDelta: (delta) => {
        if (ctx.generationSeq !== generationSeq || streams.get(streamId)?.cleanedUp) {
          return;
        }
        if (!delta) {
          return;
        }
        if (firstDeltaMs === null) {
          firstDeltaMs = Date.now() - started;
          logger.info('assistance-latency-stage', {
            connectionId: connection.connectionId,
            streamId,
            requestId,
            stage: 'first_answer_delta',
            durationMs: firstDeltaMs,
          });
        }
        send(
          socket,
          createAssistanceSuggestionDeltaMessage({
            streamId,
            requestId,
            delta: delta.slice(0, config.maxSuggestionChars),
            sequence: deltaSequence,
          }),
        );
        deltaSequence += 1;
      },
    }),
    );

    if (ctx.generationSeq !== generationSeq || streams.get(streamId)?.cleanedUp) {
      logger.info('assistance-stale-discarded', {
        connectionId: connection.connectionId,
        streamId,
        requestId,
      });
      return;
    }

    const completeness =
      result.utteranceCompleteness ?? (result.shouldSuggest ? 'complete' : 'not_eligible');
    const durationMs = Date.now() - started;

    // Incomplete / ambiguous turns wait for related continuation speech — do not answer yet.
    if (automatic && (completeness === 'incomplete' || completeness === 'ambiguous')) {
      const provisional =
        result.sourceQuestionText?.trim() ||
        ctx.segments[ctx.segments.length - 1]?.text.trim() ||
        '';
      if (focusSegmentId) {
        assistance.beginPendingTurn(streamId, {
          segmentId: focusSegmentId,
          provisionalQuestionText: provisional,
        });
      }
      assistance.clearContinuationTimer(streamId);
      const pending = assistance.get(streamId);
      if (pending) {
        pending.continuationTimer = setTimeout(() => {
          pending.continuationTimer = null;
          const active = assistance.get(streamId);
          if (!active?.pendingTurn || streams.get(streamId)?.cleanedUp) {
            return;
          }
          assistance.clearPendingTurn(streamId, true);
          active.lastAutoCompletedAtMs = Date.now();
          logger.info('assistance-continuation-expired', {
            connectionId: connection.connectionId,
            streamId,
            requestId,
            continuationWindowMs: config.continuationWindowMs,
          });
          send(
            socket,
            createAssistanceSkippedMessage({
              streamId,
              requestId,
              triggerType: 'none',
              automatic: true,
            }),
          );
          send(
            socket,
            createAssistanceStatusMessage({
              streamId,
              requestId,
              phase: 'skipped',
            }),
          );
        }, config.continuationWindowMs);
      }

      logger.info('assistance-awaiting-continuation', {
        connectionId: connection.connectionId,
        streamId,
        requestId,
        completeness,
        continuationWindowMs: config.continuationWindowMs,
        detectionMs,
        durationMs,
      });
      send(
        socket,
        createAssistanceStatusMessage({
          streamId,
          requestId,
          phase: 'awaiting_continuation',
        }),
      );
      return;
    }

    if (focusSegmentId) {
      ctx.evaluatedSegmentIds.add(focusSegmentId);
    }
    assistance.clearPendingTurn(streamId, true);

    if (!result.shouldSuggest) {
      ctx.lastAutoCompletedAtMs = Date.now();
      logger.info('assistance-skipped', {
        connectionId: connection.connectionId,
        streamId,
        requestId,
        automatic,
        completeness,
        durationMs,
      });
      send(
        socket,
        createAssistanceSkippedMessage({
          streamId,
          requestId,
          triggerType: 'none',
          automatic,
        }),
      );
      send(
        socket,
        createAssistanceStatusMessage({
          streamId,
          requestId,
          phase: 'skipped',
        }),
      );
      return;
    }

    const suggestionId = result.answerId ?? randomUUID();
    const sourceSegmentIds = (
      currentTurnSegmentIds?.length
        ? currentTurnSegmentIds
        : ctx.segments.map((segment) => segment.segmentId)
    ).slice(-16);
    const sourceQuestion = result.sourceQuestionText ?? '';
    const latestSegmentText = ctx.segments[ctx.segments.length - 1]?.text ?? '';
    logger.info('assistance-suggestion-completed', {
      connectionId: connection.connectionId,
      streamId,
      requestId,
      suggestionId,
      questionId: result.questionId,
      providerRequestId: result.providerRequestId,
      automatic,
      triggerType: result.triggerType,
      requiresPersonalization: result.requiresPersonalization,
      replyLength: result.suggestedReply.length,
      sourceQuestionChars: sourceQuestion.length,
      sourceQuestionHash: sourceQuestion ? traceHash(sourceQuestion) : undefined,
      answerHash: result.suggestedReply ? traceHash(result.suggestedReply) : undefined,
      sourceMatchesLatestSegment:
        sourceQuestion.length > 0 &&
        latestSegmentText.length > 0 &&
        (sourceQuestion.includes(latestSegmentText.trim()) ||
          latestSegmentText.includes(sourceQuestion.trim())),
      currentTurnSegmentCount: currentTurnSegmentIds?.length ?? 0,
      durationMs,
      detectionMs,
      firstDeltaMs,
      completenessAssessmentMs: detectionMs,
    });

    ctx.lastAutoCompletedAtMs = Date.now();
    try {
      deps.recordProductFeatureUse?.({
        userId: connection.userId,
        conversationMode: ctx.settings.conversationMode,
        outputLanguage: ctx.settings.outputLanguage,
      });
    } catch {
      // Product analytics must never affect assistance delivery.
    }
    send(
      socket,
      createAssistanceSuggestionMessage({
        streamId,
        requestId,
        suggestionId,
        sourceSegmentIds,
        suggestedReply: result.suggestedReply.slice(0, config.maxSuggestionChars),
        responseLanguage: result.responseLanguage,
        triggerType: result.triggerType,
        requiresPersonalization: result.requiresPersonalization,
        automatic,
        questionId: result.questionId,
        sourceQuestionText: result.sourceQuestionText?.slice(
          0,
          ASSISTANCE_MAX_SOURCE_QUESTION_LENGTH,
        ),
      }),
    );
    send(
      socket,
      createAssistanceStatusMessage({
        streamId,
        requestId,
        phase: 'completed',
      }),
    );
  } catch (error) {
    if (controller.signal.aborted || streams.get(streamId)?.cleanedUp) {
      logger.info('assistance-cancelled', {
        connectionId: connection.connectionId,
        streamId,
        requestId,
      });
      return;
    }
    const code: AssistanceErrorCode = isAssistanceServiceError(error)
      ? error.code
      : isApiError(error)
        ? error.code === 'QUOTA_EXCEEDED'
          ? 'ASSISTANCE_QUOTA_EXCEEDED'
          : error.code === 'ENTITLEMENT_DENIED'
            ? 'ASSISTANCE_FORBIDDEN'
            : 'ASSISTANCE_INTERNAL_ERROR'
        : 'ASSISTANCE_INTERNAL_ERROR';
    const providerCause =
      error && typeof error === 'object' && 'cause' in error
        ? (error as { cause?: unknown }).cause
        : undefined;
    const providerDiagnostics = isAiProviderError(providerCause)
      ? providerCause.diagnostics
      : isAiProviderError(error)
        ? error.diagnostics
        : undefined;
    logger.warn('assistance-generation-failed', {
      connectionId: connection.connectionId,
      streamId,
      requestId,
      code,
      category: isAssistanceServiceError(error) ? error.category : undefined,
      providerStatus: providerDiagnostics?.status,
      providerCode: providerDiagnostics?.code,
      providerType: providerDiagnostics?.type,
      providerParam: providerDiagnostics?.param,
      durationMs: Date.now() - started,
    });
    send(
      socket,
      createAssistanceErrorMessage(code, {
        streamId,
        requestId,
      }),
    );
    send(
      socket,
      createAssistanceStatusMessage({
        streamId,
        requestId,
        phase: 'error',
      }),
    );
  } finally {
    assistance.endGeneration(streamId, requestId);
    // Drain the newest deferred automatic segment after the active generation clears.
    const pending = assistance.get(streamId);
    if (
      pending &&
      pending.settings.automaticEnabled &&
      pending.settings.disclosureAcknowledged &&
      pending.pendingAutoSegmentId &&
      !pending.evaluatedSegmentIds.has(pending.pendingAutoSegmentId) &&
      !pending.activeRequestId &&
      !streams.get(streamId)?.cleanedUp
    ) {
      scheduleAutomaticAssistance({
        socket,
        connection,
        streamId,
        segmentId: pending.pendingAutoSegmentId,
        delayMs: 0,
        deps,
      });
    }
  }
}
