import type {
  AnswerEngine,
  ConversationAssistanceService,
  LiveTranscriptionProvider,
  TranslationEngine,
} from '@project/ai';
import type { AuthInstance } from '@project/auth';
import type { PaddleTransactionProvider } from '@project/billing';
import type { ErrorReporter, Logger, OperationalMetrics } from '@project/telemetry';
import type { DatabaseHandle } from '@project/db';

import type { ApiConfig } from '../config/api-config.js';
import type { ModelRoutingService } from '../modules/model-routing/model-routing-service.js';
import type { ApiQueueService } from '../services/queue-service.js';
import type { ApiRedisService } from '../services/redis-service.js';
import type { HealthService } from '../services/health-service.js';

/**
 * Controlled application dependencies for route handlers and services.
 * Tests may supply stubs without mutating hidden globals.
 */
export interface AppContext {
  config: ApiConfig;
  logger: Logger;
  database: DatabaseHandle;
  redisService: ApiRedisService;
  queueService: ApiQueueService;
  healthService: HealthService;
  auth: AuthInstance;
  /** M51 — local-first error capture (optional remote webhook when configured). */
  errorReporter: ErrorReporter;
  /** M51 — in-process operational metrics (not product analytics). */
  metrics: OperationalMetrics;
  /** Optional test override for live transcription providers. */
  transcriptionProviderFactory?: () => LiveTranscriptionProvider | null;
  /** Optional test override for conversation assistance. */
  assistanceServiceFactory?: () => ConversationAssistanceService | null;
  /** Optional test override for screen-vision answer generation (deterministic fixtures). */
  screenVisionAnswerEngineFactory?: () => AnswerEngine | null;
  /** Optional test override for language-barrier translation (deterministic fixtures). */
  languageBarrierTranslationEngineFactory?: () => TranslationEngine | null;
  /** Hydrated M41 model catalog + router (set when admin model routes register). */
  modelRouting?: ModelRoutingService;
  /** Optional test override for Paddle transaction creation (deterministic fixtures). */
  paddleTransactionProvider?: PaddleTransactionProvider;
  /** Optional test override for Paddle customer portal session creation. */
  createPaddlePortalSession?: (input: {
    readonly customerId: string;
    readonly subscriptionIds: string[];
  }) => Promise<{ readonly overviewUrl: string }>;
}
