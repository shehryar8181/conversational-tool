import {
  SYSTEM_PING_JOB,
  systemPingPayloadSchema,
  type SystemPingResult,
} from '../jobs/system-ping.js';
import { QueueError } from '../errors/queue-error.js';

export async function processSystemPing(rawPayload: unknown): Promise<SystemPingResult> {
  const parsed = systemPingPayloadSchema.safeParse(rawPayload);
  if (!parsed.success) {
    throw new QueueError('INVALID_PAYLOAD', 'system.ping payload is invalid.', {
      retryable: false,
    });
  }

  return {
    message: parsed.data.message,
    processedAt: new Date().toISOString(),
  };
}

export const systemPingProcessorName = SYSTEM_PING_JOB;
