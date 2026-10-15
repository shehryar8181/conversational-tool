import Fastify, { type FastifyInstance } from 'fastify';

import {
  createAuth,
  setAuthInstance,
  type AuthEmailSender,
  type AuthInstance,
} from '@project/auth';
import {
  createConsoleLogger,
  createErrorReporter,
  getSharedMetrics,
  type ErrorReporter,
  type Logger,
} from '@project/telemetry';
import type { DatabaseHandle } from '@project/db';

import type {
  AnswerEngine,
  ConversationAssistanceService,
  LiveTranscriptionProvider,
  TranslationEngine,
} from '@project/ai';
import type { PaddleTransactionProvider } from '@project/billing';

import type { ApiConfig } from '../config/api-config.js';
import type { AppContext } from '../context/app-context.js';
import { createModelRoutingService } from '../modules/model-routing/model-routing-service.js';
import { createNotificationRuntime } from '../notifications/create-notification-runtime.js';
import { createGenReqId } from '../plugins/request-context.js';
import { createHealthService } from '../services/health-service.js';
import type { ApiQueueService } from '../services/queue-service.js';
import type { ApiRedisService } from '../services/redis-service.js';
import { registerPlugins } from './register-plugins.js';
import { registerRoutes } from './register-routes.js';

const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["set-cookie"]',
  'res.headers["set-cookie"]',
  '*.password',
  '*.token',
  '*.access_token',
  '*.refresh_token',
  '*.id_token',
  '*.apiKey',
  '*.api_key',
  '*.prompt',
  '*.answer',
  '*.transcript',
  '*.extractedText',
  '*.artifactJson',
  '*.DATABASE_URL',
  '*.REDIS_URL',
  '*.BETTER_AUTH_SECRET',
  '*.OPENAI_API_KEY',
  '*.GEMINI_API_KEY',
  '*.PADDLE_API_KEY',
  '*.PADDLE_WEBHOOK_SECRET',
  '*.PADDLE_CLIENT_TOKEN',
  '*.OBSERVABILITY_ERROR_REPORT_URL',
];

export interface BuildAppOptions {
  config: ApiConfig;
  database: DatabaseHandle;
  redisService: ApiRedisService;
  queueService: ApiQueueService;
  logger?: Logger;
  errorReporter?: ErrorReporter;
  /** When false, disable Fastify's Pino logger (useful for quiet unit tests). */
  enableHttpLogger?: boolean;
  /** Injectable auth email sender (tests use FakeEmailSender). */
  emailSender?: AuthEmailSender;
  /** Pre-built auth instance (tests). */
  auth?: AuthInstance;
  /** Optional transcription provider factory (tests). */
  transcriptionProviderFactory?: () => LiveTranscriptionProvider | null;
  /** Optional assistance service factory (tests). */
  assistanceServiceFactory?: () => ConversationAssistanceService | null;
  /** Optional screen-vision answer engine factory (tests). */
  screenVisionAnswerEngineFactory?: () => AnswerEngine | null;
  /** Optional language-barrier translation engine factory (tests). */
  languageBarrierTranslationEngineFactory?: () => TranslationEngine | null;
  /** Optional Paddle transaction provider (tests). */
  paddleTransactionProvider?: PaddleTransactionProvider;
  /** Optional Paddle customer portal session factory (tests). */
  createPaddlePortalSession?: (input: {
    readonly customerId: string;
    readonly subscriptionIds: string[];
  }) => Promise<{ readonly overviewUrl: string }>;
}

/**
 * Create and configure the Fastify application without listening on a port.
 */
export async function buildApp(options: BuildAppOptions): Promise<FastifyInstance> {
  const { config, database, redisService, queueService } = options;
  const logger =
    options.logger ??
    createConsoleLogger({
      serviceName: config.serviceName,
      environment: config.environment,
      minLevel: config.observability?.logLevel ?? config.logLevel,
    });
  const metrics = getSharedMetrics();
  const errorReporter =
    options.errorReporter ??
    createErrorReporter({
      serviceName: config.serviceName,
      environment: config.environment,
      logger,
      remote: {
        enabled: Boolean(config.observability?.errorReportEnabled),
        endpointUrl: config.observability?.errorReportUrl ?? undefined,
        timeoutMs: config.observability?.errorReportTimeoutMs,
      },
    });
  const enableHttpLogger = options.enableHttpLogger ?? config.environment !== 'test';

  const notificationRuntime =
    options.emailSender === undefined
      ? createNotificationRuntime({
          database,
          queueService,
          environment: config.environment,
          emailDeliveryEnabled: config.auth.emailDeliveryEnabled,
        })
      : null;
  const emailSender = options.emailSender ?? notificationRuntime!.emailSender;
  const auth =
    options.auth ??
    createAuth({
      db: database.db,
      config: config.auth,
      emailSender,
      environment: config.environment,
    });
  setAuthInstance(auth);

  const app = Fastify({
    genReqId: createGenReqId(),
    requestIdHeader: false,
    bodyLimit: config.bodyLimitBytes,
    pluginTimeout: 30_000,
    logger: enableHttpLogger
      ? {
          level: config.logLevel,
          redact: {
            paths: REDACT_PATHS,
            censor: '[Redacted]',
          },
          serializers: {
            req(request) {
              return {
                method: request.method,
                url: request.url,
                requestId: request.id,
              };
            },
          },
        }
      : false,
  });

  const healthService = createHealthService(config, database, redisService);

  const modelRouting = createModelRoutingService({
    db: database.db,
    logger,
    textModel: config.assistance.model,
    visionModel: config.assistance.visionModel,
    transcriptionModel: config.transcription.model,
  });
  await modelRouting.hydrate();

  const context: AppContext = {
    config,
    logger,
    database,
    redisService,
    queueService,
    healthService,
    auth,
    errorReporter,
    metrics,
    transcriptionProviderFactory: options.transcriptionProviderFactory,
    assistanceServiceFactory: options.assistanceServiceFactory,
    screenVisionAnswerEngineFactory: options.screenVisionAnswerEngineFactory,
    languageBarrierTranslationEngineFactory: options.languageBarrierTranslationEngineFactory,
    paddleTransactionProvider: options.paddleTransactionProvider,
    createPaddlePortalSession: options.createPaddlePortalSession,
    modelRouting,
  };

  app.decorate('appContext', context);
  app.decorate('auth', auth);

  await registerPlugins(app, config);
  await registerRoutes(app);

  return app;
}
