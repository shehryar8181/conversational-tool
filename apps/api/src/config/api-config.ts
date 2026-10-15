import {
  assertProductionRuntimeGuards,
  loadApiHttpConfig,
  loadAssistanceConfig,
  loadAuthConfig,
  loadDatabaseConfig,
  loadEmailConfig,
  loadFeatureFlagsConfig,
  loadObservabilityConfig,
  loadPaddleBillingConfig,
  loadQueueConfig,
  loadRealtimeConfig,
  loadRedisConfig,
  loadResumeImportConfig,
  loadRuntimeConfig,
  loadTranscriptionConfig,
  type ApiHttpConfig,
  type AssistanceConfig,
  type AuthConfig,
  type DatabaseConfig,
  type EmailConfig,
  type FeatureFlagsConfig,
  type ObservabilityConfig,
  type PaddleBillingConfig,
  type QueueConfig,
  type RealtimeConfig,
  type RedisConfig,
  type ResumeImportConfig,
  type TranscriptionConfig,
} from '@project/config';

export interface ApiConfig {
  environment: ReturnType<typeof loadRuntimeConfig>['environment'];
  serviceName: 'api';
  host: string;
  port: number;
  corsOrigins: string[];
  bodyLimitBytes: number;
  logLevel: ApiHttpConfig['logLevel'];
  docsEnabled: boolean;
  database: DatabaseConfig;
  redis: RedisConfig;
  queue: QueueConfig;
  auth: AuthConfig;
  email: EmailConfig;
  realtime: RealtimeConfig;
  transcription: TranscriptionConfig;
  assistance: AssistanceConfig;
  resumeImport: ResumeImportConfig;
  featureFlags: FeatureFlagsConfig;
  observability: ObservabilityConfig;
  paddleBilling: PaddleBillingConfig;
}

export function loadApiConfig(): ApiConfig {
  const runtime = loadRuntimeConfig('api');
  const http = loadApiHttpConfig({ environment: runtime.environment });
  const auth = loadAuthConfig({
    environment: runtime.environment,
    corsOrigins: http.corsOrigins,
  });
  const database = loadDatabaseConfig();
  const redis = loadRedisConfig();
  const queue = loadQueueConfig();

  if (runtime.environment === 'production') {
    assertProductionRuntimeGuards({
      databaseUrl: database.databaseUrl,
      redisUrl: redis.redisUrl,
      authBaseUrl: auth.baseUrl,
      corsOrigins: http.corsOrigins,
      queuePrefix: queue.prefix,
    });
  }

  return {
    environment: runtime.environment,
    serviceName: 'api',
    host: http.host,
    port: http.port,
    corsOrigins: http.corsOrigins,
    bodyLimitBytes: http.bodyLimitBytes,
    logLevel: http.logLevel,
    docsEnabled: http.docsEnabled,
    database,
    redis,
    queue,
    auth,
    email: loadEmailConfig({ environment: runtime.environment }),
    realtime: loadRealtimeConfig(),
    transcription: loadTranscriptionConfig(),
    assistance: loadAssistanceConfig(),
    resumeImport: loadResumeImportConfig(),
    featureFlags: loadFeatureFlagsConfig(),
    observability: loadObservabilityConfig(),
    paddleBilling: loadPaddleBillingConfig(),
  };
}
