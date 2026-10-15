import './load-test-env.js';

import type { FastifyInstance } from 'fastify';

import type {
  AnswerEngine,
  ConversationAssistanceService,
  LiveTranscriptionProvider,
  TranslationEngine,
} from '@project/ai';
import { FakeEmailSender, type AuthEmailSender, type AuthInstance } from '@project/auth';
import type { PaddleTransactionProvider } from '@project/billing';
import { createDatabase, type DatabaseHandle } from '@project/db';

import { buildApp } from '../../src/bootstrap/build-app.js';
import { loadApiConfig, type ApiConfig } from '../../src/config/api-config.js';
import { createApiQueueService, type ApiQueueService } from '../../src/services/queue-service.js';
import { createApiRedisService, type ApiRedisService } from '../../src/services/redis-service.js';

export interface TestAppBundle {
  app: FastifyInstance;
  config: ApiConfig;
  database: DatabaseHandle;
  redisService: ApiRedisService;
  queueService: ApiQueueService;
  emailSender: AuthEmailSender;
  close(): Promise<void>;
}

export interface BuildTestAppOptions {
  config?: Omit<
    Partial<ApiConfig>,
    | 'assistance'
    | 'transcription'
    | 'observability'
    | 'auth'
    | 'featureFlags'
    | 'paddleBilling'
  > & {
    assistance?: Partial<ApiConfig['assistance']>;
    transcription?: Partial<ApiConfig['transcription']>;
    observability?: Partial<ApiConfig['observability']>;
    auth?: Partial<ApiConfig['auth']>;
    featureFlags?: Partial<ApiConfig['featureFlags']>;
    paddleBilling?: Partial<ApiConfig['paddleBilling']>;
  };
  database?: DatabaseHandle;
  redisService?: ApiRedisService;
  queueService?: ApiQueueService;
  connectInfrastructure?: boolean;
  docsEnabled?: boolean;
  environment?: ApiConfig['environment'];
  emailSender?: AuthEmailSender;
  auth?: AuthInstance;
  authConfig?: Partial<ApiConfig['auth']>;
  transcriptionProviderFactory?: () => LiveTranscriptionProvider | null;
  assistanceServiceFactory?: () => ConversationAssistanceService | null;
  screenVisionAnswerEngineFactory?: () => AnswerEngine | null;
  languageBarrierTranslationEngineFactory?: () => TranslationEngine | null;
  paddleTransactionProvider?: PaddleTransactionProvider;
  createPaddlePortalSession?: (input: {
    readonly customerId: string;
    readonly subscriptionIds: string[];
  }) => Promise<{ readonly overviewUrl: string }>;
}

export async function buildTestApp(options: BuildTestAppOptions = {}): Promise<TestAppBundle> {
  const base = loadApiConfig();
  const environment = options.environment ?? options.config?.environment ?? 'test';
  const emailSender = options.emailSender ?? new FakeEmailSender();

  const config: ApiConfig = {
    ...base,
    ...options.config,
    environment,
    docsEnabled:
      options.docsEnabled ??
      options.config?.docsEnabled ??
      (environment === 'production' ? false : base.docsEnabled),
    auth: {
      ...base.auth,
      ...options.config?.auth,
      ...options.authConfig,
      // Non-production tests default to verification off; production-mode tests must satisfy policy.
      requireEmailVerification:
        options.authConfig?.requireEmailVerification ??
        options.config?.auth?.requireEmailVerification ??
        environment === 'production',
      emailDeliveryEnabled:
        options.authConfig?.emailDeliveryEnabled ??
        options.config?.auth?.emailDeliveryEnabled ??
        (environment === 'production' || emailSender.name === 'fake'),
    },
    // Deep-merge nested configs so partial test overrides cannot drop required fields
    // (e.g. visionModel) needed by model routing startup.
    assistance: {
      ...base.assistance,
      ...options.config?.assistance,
    },
    transcription: {
      ...base.transcription,
      ...options.config?.transcription,
    },
    observability: {
      ...base.observability,
      ...options.config?.observability,
    },
    paddleBilling: {
      ...base.paddleBilling,
      ...options.config?.paddleBilling,
    },
  };

  const database = options.database ?? createDatabase(config.database);
  const redisService = options.redisService ?? createApiRedisService(config.redis);
  const queueService = options.queueService ?? createApiQueueService();

  if (options.connectInfrastructure !== false) {
    if (!options.redisService) {
      await redisService.connect();
    }
    if (!options.queueService) {
      await queueService.connect();
    }
  }

  const app = await buildApp({
    config,
    database,
    redisService,
    queueService,
    enableHttpLogger: false,
    emailSender,
    auth: options.auth,
    transcriptionProviderFactory: options.transcriptionProviderFactory,
    assistanceServiceFactory: options.assistanceServiceFactory,
    screenVisionAnswerEngineFactory: options.screenVisionAnswerEngineFactory,
    languageBarrierTranslationEngineFactory: options.languageBarrierTranslationEngineFactory,
    paddleTransactionProvider: options.paddleTransactionProvider,
    createPaddlePortalSession: options.createPaddlePortalSession,
  });

  const ownsDatabase = !options.database;
  const ownsRedis = !options.redisService;
  const ownsQueue = !options.queueService;

  return {
    app,
    config,
    database,
    redisService,
    queueService,
    emailSender,
    async close() {
      await app.close();
      if (ownsQueue) {
        await queueService.close().catch(() => undefined);
      }
      if (ownsRedis) {
        await redisService.close().catch(() => undefined);
      }
      if (ownsDatabase) {
        await database.close().catch(() => undefined);
      }
    },
  };
}

export function stubRedis(status: 'ok' | 'error' = 'ok'): ApiRedisService {
  return {
    connect: async () => undefined,
    health: async () => (status === 'ok' ? { status: 'ok', latencyMs: 1 } : { status: 'error' }),
    close: async () => undefined,
  } as ApiRedisService;
}

export function stubQueue(): ApiQueueService {
  return {
    connect: async () => undefined,
    isConnected: () => false,
    close: async () => undefined,
    enqueueSystemPing: async () => {
      throw new Error('not used');
    },
    enqueueUsagePersist: async () => {
      throw new Error('not used');
    },
    enqueueNotificationEmailDeliver: async () => {
      throw new Error('not used');
    },
    enqueuePrivacyExport: async () => {
      throw new Error('not used');
    },
    enqueuePrivacyPurge: async () => {
      throw new Error('not used');
    },
    enqueuePrivacyRetentionCleanup: async () => {
      throw new Error('not used');
    },
    waitForSystemPingResult: async () => {
      throw new Error('not used');
    },
    getManager: () => {
      throw new Error('not used');
    },
  } as unknown as ApiQueueService;
}
