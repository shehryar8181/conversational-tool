import './load-env.js';

import {
  FakeConversationAssistanceService,
  FakeLiveTranscriptionProvider,
} from '@project/ai';
import {
  closeSharedDatabase,
  createDatabase,
  setSharedDatabase,
  verifyDatabaseConnection,
} from '@project/db';
import { createConsoleLogger } from '@project/telemetry';

import { buildApp } from './bootstrap/build-app.js';
import { loadApiConfig } from './config/api-config.js';
import { createApiQueueService } from './services/queue-service.js';
import { createApiRedisService } from './services/redis-service.js';

async function startServer(): Promise<void> {
  const config = loadApiConfig();
  const logger = createConsoleLogger(config.serviceName);

  const database = createDatabase(config.database);
  setSharedDatabase(database);

  const redisService = createApiRedisService(config.redis);
  const queueService = createApiQueueService();

  try {
    await verifyDatabaseConnection(database);
    await redisService.connect();
    await queueService.connect();
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Infrastructure unavailable';
    console.error('[api] failed to start:', message);
    console.error('[api] Try `pnpm infra:up` then `pnpm redis:health` / `pnpm infra:health`.');
    await queueService.close().catch(() => undefined);
    await redisService.close().catch(() => undefined);
    await closeSharedDatabase().catch(() => undefined);
    process.exitCode = 1;
    return;
  }

  const e2eFakeAssistance =
    process.env.E2E_FAKE_ASSISTANCE === '1' && config.environment !== 'production';
  if (e2eFakeAssistance) {
    logger.warn('e2e-fake-assistance-enabled', {
      hint: 'Deterministic FakeConversationAssistanceService is active for E2E only.',
    });
  }

  const fakeAssistance = e2eFakeAssistance ? new FakeConversationAssistanceService() : null;
  const fakeTranscription = e2eFakeAssistance ? new FakeLiveTranscriptionProvider() : null;

  const app = await buildApp({
    config,
    database,
    redisService,
    queueService,
    logger,
    ...(e2eFakeAssistance
      ? {
          assistanceServiceFactory: () => fakeAssistance,
          transcriptionProviderFactory: () => fakeTranscription,
        }
      : {}),
  });


  let shuttingDown = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    console.log(`[api] shutting down (${signal})`);
    try {
      await app.close();
      await queueService.close();
      await redisService.close();
      await closeSharedDatabase();
    } catch {
      // Avoid noisy stack traces during normal shutdown.
    }
    process.exit(0);
  };

  process.once('SIGINT', () => {
    void shutdown('SIGINT');
  });
  process.once('SIGTERM', () => {
    void shutdown('SIGTERM');
  });

  await app.listen({ port: config.port, host: config.host });
  console.log(`[api] listening on http://${config.host}:${config.port}`);
  logger.info('api-started', {
    host: config.host,
    port: config.port,
    environment: config.environment,
  });
  logger.info('transcription-config', {
    enabled: config.transcription.enabled,
    providerConfigured: Boolean(config.transcription.openaiApiKey),
    model: config.transcription.model,
    provider: config.transcription.provider,
  });
  logger.info('assistance-config', {
    enabled: config.assistance.enabled,
    textProvider: config.assistance.textProvider,
    providerConfigured: Boolean(config.assistance.openaiApiKey),
    model: config.assistance.model,
  });
  if (config.transcription.enabled && !config.transcription.openaiApiKey) {
    logger.warn('transcription-missing-openai-api-key', {
      hint: 'Set OPENAI_API_KEY in the monorepo root .env (server-only) and restart the API.',
    });
  }
}

startServer().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Unknown startup failure';
  console.error('[api] failed to start:', message);
  console.error('[api] Try `pnpm infra:up` then `pnpm redis:health`.');
  void closeSharedDatabase().finally(() => {
    process.exitCode = 1;
  });
});
