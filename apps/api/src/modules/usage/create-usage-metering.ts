import type { AppDatabase } from '@project/db';
import type { Logger } from '@project/telemetry';

import type { ApiQueueService } from '../../services/queue-service.js';
import { UsageMeteringService } from './usage-metering-service.js';

/**
 * Build metering service with optional durable BullMQ recovery when the queue is connected.
 */
export function createUsageMeteringService(options: {
  readonly db: AppDatabase;
  readonly logger: Logger;
  readonly queueService?: ApiQueueService | null;
}): UsageMeteringService {
  const queueService = options.queueService;
  const canEnqueue =
    !!queueService &&
    typeof queueService.isConnected === 'function' &&
    queueService.isConnected() &&
    typeof queueService.enqueueUsagePersist === 'function';
  return new UsageMeteringService({
    db: options.db,
    logger: options.logger,
    enqueuePersist: canEnqueue
      ? async (payload) => {
          await queueService.enqueueUsagePersist(payload);
        }
      : undefined,
  });
}
