import { QueueError } from '../errors/queue-error.js';
import {
  notificationEmailDeliverPayloadSchema,
  type NotificationEmailDeliverResult,
} from '../jobs/notification-email-deliver.js';

export interface NotificationEmailDeliverDeps {
  readonly processDeliveryById: (
    deliveryId: string,
  ) => Promise<{ readonly status: 'provider_accepted' | 'queued' }>;
}

/**
 * Retry a previously persisted email delivery intent.
 * Does not mutate accounts or regenerate auth tokens.
 */
export async function processNotificationEmailDeliver(
  payload: unknown,
  deps: NotificationEmailDeliverDeps,
): Promise<NotificationEmailDeliverResult> {
  const parsed = notificationEmailDeliverPayloadSchema.safeParse(payload);
  if (!parsed.success) {
    throw new QueueError('INVALID_PAYLOAD', 'notification.email.deliver payload is invalid.', {
      retryable: false,
    });
  }

  try {
    const result = await deps.processDeliveryById(parsed.data.deliveryId);
    return {
      deliveryId: parsed.data.deliveryId,
      status: result.status,
    };
  } catch (error) {
    const retryable =
      error instanceof Error &&
      'retryable' in error &&
      Boolean((error as { retryable?: unknown }).retryable);
    throw new QueueError(
      retryable ? 'INFRASTRUCTURE' : 'INVALID_PAYLOAD',
      'Failed to process notification email delivery.',
      { retryable, cause: error },
    );
  }
}
