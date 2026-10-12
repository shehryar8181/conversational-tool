import type { WebSocket } from 'ws';

import type { ConversationAssistanceService, LiveTranscriptionProvider } from '@project/ai';
import { getAuthSession, isAuthSessionActive, type AuthInstance } from '@project/auth';
import type { AssistanceConfig, RealtimeConfig, TranscriptionConfig } from '@project/config';
import type { AppDatabase } from '@project/db';
import type { ModelRouter } from '@project/models';
import {
  REALTIME_CLOSE_CODES,
  REALTIME_PROTOCOL_VERSION,
  createConnectionErrorMessage,
  createConnectionPongMessage,
  createConnectionReadyMessage,
  parseClientToServerMessage,
  serializeRealtimeMessage,
  type RealtimeErrorCode,
} from '@project/realtime';
import type { Logger } from '@project/telemetry';

import { mapConversationModeToAnalyticsFeature } from '@project/validation';

import { ProfessionalProfileService } from '../professional-profile/professional-profile-service.js';
import { ProductAnalyticsService } from '../product-analytics/product-analytics-service.js';
import type { QuotaAdmissionService } from '../entitlements/quota-admission-service.js';
import type { UsageMeteringService } from '../usage/usage-metering-service.js';
import type { AssistanceContextRegistry } from './assistance-context.js';
import {
  cleanupConnectionAssistance,
  cleanupStreamAssistance,
  handleAssistanceConfigure,
  handleAssistanceRequest,
  onAssistanceTranscriptFinal,
  type AssistanceHandlerDeps,
} from './assistance-handler.js';
import {
  RealtimeConnectionRegistry,
  type RegisteredRealtimeConnection,
} from './connection-registry.js';
import { isTrustedRealtimeOrigin } from './origin-policy.js';
import {
  cleanupConnectionTranscription,
  handleAudioChunk,
  handleTranscriptionStart,
  handleTranscriptionStop,
  type TranscriptionHandlerDeps,
} from './transcription-handler.js';
import type { TranscriptionStreamRegistry } from './transcription-stream-registry.js';

export interface RealtimeHandlerDeps {
  readonly auth: AuthInstance;
  readonly db: AppDatabase;
  readonly config: RealtimeConfig;
  readonly transcription: TranscriptionConfig;
  readonly assistance: AssistanceConfig;
  readonly trustedOrigins: readonly string[];
  readonly logger: Logger;
  readonly registry: RealtimeConnectionRegistry;
  readonly streams: TranscriptionStreamRegistry;
  readonly assistanceContexts: AssistanceContextRegistry;
  readonly transcriptionProviderFactory?: () => LiveTranscriptionProvider | null;
  readonly assistanceServiceFactory: () => ConversationAssistanceService | null;
  readonly usageMetering?: UsageMeteringService;
  readonly quotaAdmission?: QuotaAdmissionService;
  /** M41 router for realtime transcription model selection. */
  readonly modelRouter?: ModelRouter;
}

function safeClose(socket: WebSocket, code: number, reason: string): void {
  try {
    if (socket.readyState === socket.OPEN || socket.readyState === socket.CONNECTING) {
      socket.close(code, reason.slice(0, 120));
    }
  } catch {
    // Socket may already be closed.
  }
}

function sendJson(
  socket: WebSocket,
  message: Parameters<typeof serializeRealtimeMessage>[0],
): void {
  if (socket.readyState !== socket.OPEN) {
    return;
  }
  socket.send(serializeRealtimeMessage(message));
}

function sendErrorAndMaybeClose(
  socket: WebSocket,
  entry: RegisteredRealtimeConnection | null,
  registry: RealtimeConnectionRegistry,
  code: RealtimeErrorCode,
  closeCode: number,
  terminal: boolean,
): void {
  try {
    sendJson(socket, createConnectionErrorMessage(code));
  } catch {
    // Ignore serialize/send failures on a bad socket.
  }
  if (terminal) {
    if (entry) {
      registry.markClosing(entry.connectionId);
    }
    safeClose(socket, closeCode, code);
  }
}

export async function acceptRealtimeConnection(
  socket: WebSocket,
  headers: Record<string, string | string[] | undefined>,
  deps: RealtimeHandlerDeps,
): Promise<void> {
  const {
    auth,
    db,
    config,
    trustedOrigins,
    logger,
    registry,
    streams,
    transcription,
    assistance,
    assistanceContexts,
  } = deps;

  const professionalProfiles = new ProfessionalProfileService(db);
  const productAnalytics = new ProductAnalyticsService(db, logger);
  const assistanceDeps: AssistanceHandlerDeps = {
    config: assistance,
    logger,
    streams,
    assistance: assistanceContexts,
    assistanceServiceFactory: deps.assistanceServiceFactory,
    loadProfileFacts: async (userId) => {
      const row = await professionalProfiles.getPersonalizationContext(userId);
      if (!row) {
        return null;
      }
      return {
        professionalSummary: row.professionalSummary,
        currentRole: row.currentRole,
        industry: row.industry,
        skills: row.skills,
        projects: row.projects,
        achievements: row.achievements,
        education: row.education,
        goals: row.goals,
        experiences: row.experiences,
        certifications: row.certifications,
        languages: row.languages,
        links: row.links,
        personalizationEnabled: row.personalizationEnabled,
      };
    },
    recordProductFeatureUse: ({ userId, conversationMode, outputLanguage }) => {
      const feature = mapConversationModeToAnalyticsFeature(conversationMode);
      if (feature) {
        void productAnalytics.recordFeatureUse(userId, feature, 'desktop');
      }
      if (
        outputLanguage &&
        outputLanguage !== 'same' &&
        outputLanguage !== 'auto'
      ) {
        void productAnalytics.recordFeatureUse(userId, 'multilingual_assistance', 'desktop');
      }
    },
  };

  const transcriptionDeps: TranscriptionHandlerDeps = {
    config: transcription,
    logger,
    streams,
    providerFactory: deps.transcriptionProviderFactory,
    usageMetering: deps.usageMetering,
    quotaAdmission: deps.quotaAdmission,
    modelRouter: deps.modelRouter,
    onFinalTranscript: (socket, connection, final) => {
      onAssistanceTranscriptFinal(socket, connection, final, assistanceDeps);
    },
    onStreamStopped: (streamId) => {
      cleanupStreamAssistance(streamId, assistanceDeps);
    },
  };

  if (!isTrustedRealtimeOrigin(headers.origin, trustedOrigins)) {
    logger.warn('realtime-origin-rejected');
    safeClose(socket, REALTIME_CLOSE_CODES.POLICY_VIOLATION, 'ORIGIN_REJECTED');
    return;
  }

  let identity;
  try {
    identity = await getAuthSession(auth, db, headers);
  } catch {
    logger.warn('realtime-auth-check-failed');
    safeClose(socket, REALTIME_CLOSE_CODES.INTERNAL_ERROR, 'INTERNAL_ERROR');
    return;
  }

  if (!identity) {
    logger.info('realtime-auth-rejected');
    safeClose(socket, REALTIME_CLOSE_CODES.UNAUTHORIZED, 'UNAUTHENTICATED');
    return;
  }

  const capacity = registry.canAccept(identity.user.id);
  if (!capacity.ok) {
    logger.info('realtime-connection-limit', { reason: capacity.reason });
    safeClose(socket, REALTIME_CLOSE_CODES.RATE_LIMITED, 'CONNECTION_LIMIT');
    return;
  }

  const entry = registry.register({
    userId: identity.user.id,
    sessionId: identity.sessionId,
    socket,
  });

  logger.info('realtime-connected', {
    connectionId: entry.connectionId,
  });

  const cleanup = (reason: string): void => {
    if (!registry.cleanup(entry.connectionId)) {
      return;
    }
    cleanupConnectionAssistance(entry.connectionId, assistanceDeps);
    void cleanupConnectionTranscription(
      entry.connectionId,
      transcriptionDeps,
      reason === 'session-invalid'
        ? 'session-invalid'
        : reason === 'server-shutdown'
          ? 'shutdown'
          : 'socket-close',
    );
    logger.info('realtime-disconnected', {
      connectionId: entry.connectionId,
      reason,
    });
  };

  entry.heartbeatTimer = setInterval(
    () => {
      const current = registry.get(entry.connectionId);
      if (!current || current.state !== 'connected') {
        return;
      }
      if (Date.now() - current.lastActivityAt.getTime() < config.heartbeatTimeoutMs) {
        return;
      }
      logger.info('realtime-heartbeat-timeout', { connectionId: entry.connectionId });
      sendErrorAndMaybeClose(
        current.socket,
        current,
        registry,
        'HEARTBEAT_TIMEOUT',
        REALTIME_CLOSE_CODES.POLICY_VIOLATION,
        true,
      );
      cleanup('heartbeat-timeout');
    },
    Math.min(15_000, Math.max(1_000, Math.floor(config.heartbeatTimeoutMs / 3))),
  );

  entry.sessionRecheckTimer = setInterval(() => {
    void (async () => {
      const result = await isAuthSessionActive(db, {
        sessionId: entry.sessionId,
        userId: entry.userId,
      });
      if (!result.ok) {
        // Temporary dependency outage — do not treat as session revocation.
        return;
      }
      if (!result.active) {
        logger.info('realtime-session-invalid', { connectionId: entry.connectionId });
        sendErrorAndMaybeClose(
          socket,
          entry,
          registry,
          'SESSION_INVALID',
          REALTIME_CLOSE_CODES.UNAUTHORIZED,
          true,
        );
        cleanup('session-invalid');
      }
    })();
  }, config.sessionRecheckIntervalMs);

  socket.on('message', (data, isBinary) => {
    if (entry.cleanedUp) {
      return;
    }

    if (isBinary) {
      const violations = registry.incrementProtocolViolation(entry.connectionId);
      sendErrorAndMaybeClose(
        socket,
        entry,
        registry,
        'UNSUPPORTED_MESSAGE_TYPE',
        REALTIME_CLOSE_CODES.UNSUPPORTED_DATA,
        violations >= config.maxProtocolViolations,
      );
      if (violations >= config.maxProtocolViolations) {
        cleanup('protocol-violations');
      }
      return;
    }

    const text = typeof data === 'string' ? data : data.toString('utf8');
    if (Buffer.byteLength(text, 'utf8') > config.maxMessageBytes) {
      sendErrorAndMaybeClose(
        socket,
        entry,
        registry,
        'MESSAGE_TOO_LARGE',
        REALTIME_CLOSE_CODES.MESSAGE_TOO_BIG,
        true,
      );
      cleanup('message-too-large');
      return;
    }

    if (!registry.recordMessage(entry.connectionId)) {
      sendErrorAndMaybeClose(
        socket,
        entry,
        registry,
        'RATE_LIMITED',
        REALTIME_CLOSE_CODES.RATE_LIMITED,
        true,
      );
      cleanup('rate-limited');
      return;
    }

    const parsed = parseClientToServerMessage(text);
    if (!parsed.ok) {
      const violations = registry.incrementProtocolViolation(entry.connectionId);
      const terminal =
        parsed.code === 'UNSUPPORTED_PROTOCOL_VERSION' ||
        parsed.code === 'MESSAGE_TOO_LARGE' ||
        violations >= config.maxProtocolViolations;
      sendErrorAndMaybeClose(
        socket,
        entry,
        registry,
        parsed.code,
        parsed.code === 'UNSUPPORTED_PROTOCOL_VERSION'
          ? REALTIME_CLOSE_CODES.PROTOCOL_ERROR
          : parsed.code === 'MESSAGE_TOO_LARGE'
            ? REALTIME_CLOSE_CODES.MESSAGE_TOO_BIG
            : REALTIME_CLOSE_CODES.PROTOCOL_ERROR,
        terminal,
      );
      if (terminal) {
        cleanup('protocol-error');
      }
      return;
    }

    registry.touch(entry.connectionId);

    if (parsed.message.type === 'connection.ping') {
      sendJson(socket, createConnectionPongMessage(parsed.message.messageId));
      return;
    }

    if (parsed.message.type === 'connection.close') {
      registry.markClosing(entry.connectionId);
      safeClose(socket, REALTIME_CLOSE_CODES.NORMAL, 'client-close');
      cleanup('client-close');
      return;
    }

    if (parsed.message.type === 'transcription.start') {
      void handleTranscriptionStart(socket, entry, parsed.message, transcriptionDeps);
      return;
    }

    if (parsed.message.type === 'audio.chunk') {
      handleAudioChunk(socket, entry, parsed.message, transcriptionDeps);
      return;
    }

    if (parsed.message.type === 'transcription.stop') {
      void handleTranscriptionStop(socket, entry, parsed.message, transcriptionDeps);
      return;
    }

    if (parsed.message.type === 'assistance.configure') {
      handleAssistanceConfigure(socket, entry, parsed.message, assistanceDeps);
      return;
    }

    if (parsed.message.type === 'assistance.request') {
      handleAssistanceRequest(socket, entry, parsed.message, assistanceDeps);
    }
  });

  socket.on('close', () => {
    cleanup('socket-close');
  });

  socket.on('error', () => {
    cleanup('socket-error');
  });

  try {
    sendJson(
      socket,
      createConnectionReadyMessage({
        connectionId: entry.connectionId,
        protocolVersion: REALTIME_PROTOCOL_VERSION,
      }),
    );
  } catch {
    safeClose(socket, REALTIME_CLOSE_CODES.INTERNAL_ERROR, 'INTERNAL_ERROR');
    cleanup('ready-send-failed');
  }
}

export function shutdownRealtimeConnections(
  registry: RealtimeConnectionRegistry,
  logger: Logger,
): void {
  const entries = registry.clearAll();
  for (const entry of entries) {
    safeClose(entry.socket, REALTIME_CLOSE_CODES.GOING_AWAY, 'server-shutdown');
  }
  if (entries.length > 0) {
    logger.info('realtime-shutdown', { closed: entries.length });
  }
}
