import type { FastifyInstance, FastifyRequest } from 'fastify';
import websocket from '@fastify/websocket';

import {
  createConversationAssistanceService,
  createMeteredTextModelProvider,
  createTextModelProvider,
  type ConversationAssistanceService,
  type TextProviderId,
} from '@project/ai';
import { REALTIME_PATH } from '@project/realtime';

import { createUsageMeteringService } from '../usage/create-usage-metering.js';
import { AssistanceContextRegistry } from './assistance-context.js';
import { RealtimeConnectionRegistry } from './connection-registry.js';
import { acceptRealtimeConnection, shutdownRealtimeConnections } from './realtime-handler.js';
import { TranscriptionStreamRegistry } from './transcription-stream-registry.js';

function defaultAssistanceFactory(
  enabled: boolean,
  textProvider: TextProviderId,
  apiKey: string | null,
  model: string,
  requestTimeoutMs: number,
  maxOutputTokens: number,
  metering: ReturnType<typeof createUsageMeteringService>,
): () => ConversationAssistanceService | null {
  return () => {
    if (!enabled || !apiKey) {
      return null;
    }
    const inner = createTextModelProvider({
      provider: textProvider,
      apiKey,
      model,
      requestTimeoutMs,
    });
    const provider = createMeteredTextModelProvider({
      provider: inner,
      recordUsage: metering.createRecorder(),
      defaultAttribution: {
        feature: 'answer_generation',
        operation: 'text_generation',
      },
    });
    return createConversationAssistanceService({
      textProvider: provider,
      maxOutputTokens,
      model,
    });
  };
}

export async function registerRealtimeRoutes(app: FastifyInstance): Promise<void> {
  const {
    config,
    logger,
    database,
    auth,
    queueService,
    transcriptionProviderFactory,
    assistanceServiceFactory,
  } = app.appContext;
  const usageMetering = createUsageMeteringService({
    db: database.db,
    logger,
    queueService,
  });
  const registry = new RealtimeConnectionRegistry(config.realtime);
  const streams = new TranscriptionStreamRegistry(config.transcription);
  const assistance = new AssistanceContextRegistry(config.assistance);

  await app.register(websocket, {
    options: {
      maxPayload: config.realtime.maxMessageBytes,
    },
  });

  app.get(
    REALTIME_PATH,
    {
      websocket: true,
      schema: {
        hide: true,
      },
    },
    (socket, request: FastifyRequest) => {
      void acceptRealtimeConnection(socket, request.headers, {
        auth,
        db: database.db,
        config: config.realtime,
        transcription: config.transcription,
        assistance: config.assistance,
        trustedOrigins: config.auth.trustedOrigins,
        logger,
        registry,
        streams,
        assistanceContexts: assistance,
        transcriptionProviderFactory,
        usageMetering,
        assistanceServiceFactory:
          assistanceServiceFactory ??
          defaultAssistanceFactory(
            config.assistance.enabled,
            config.assistance.textProvider,
            config.assistance.openaiApiKey,
            config.assistance.model,
            config.assistance.requestTimeoutMs,
            config.assistance.maxOutputTokens,
            usageMetering,
          ),
      });
    },
  );

  app.addHook('onClose', async () => {
    await streams.clearAll();
    shutdownRealtimeConnections(registry, logger);
  });
}
