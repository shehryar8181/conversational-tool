import type { ConversationAssistanceService, LiveTranscriptionProvider } from '@project/ai';
import type { AuthInstance } from '@project/auth';
import type { Logger } from '@project/telemetry';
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
  /** Optional test override for live transcription providers. */
  transcriptionProviderFactory?: () => LiveTranscriptionProvider | null;
  /** Optional test override for conversation assistance. */
  assistanceServiceFactory?: () => ConversationAssistanceService | null;
  /** Hydrated M41 model catalog + router (set when admin model routes register). */
  modelRouting?: ModelRoutingService;
}
