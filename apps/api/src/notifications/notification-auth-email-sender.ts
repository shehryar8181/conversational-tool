import { AuthError, type AuthEmailMessage, type AuthEmailSender } from '@project/auth';
import {
  NotificationError,
  isNotificationError,
  type NotificationService,
} from '@project/notifications';

/**
 * Bridges Better Auth's AuthEmailSender to the canonical notification service.
 * Resolving send() means provider acceptance or a durable retry was queued —
 * not confirmed mailbox delivery.
 */
export class NotificationAuthEmailSender implements AuthEmailSender {
  readonly name = 'notifications';

  constructor(private readonly notifications: NotificationService) {}

  async send(message: AuthEmailMessage): Promise<void> {
    if (!message.actionUrl) {
      throw new AuthError(
        'EMAIL_UNAVAILABLE',
        'Auth email messages require an actionUrl for template rendering.',
      );
    }

    try {
      await this.notifications.dispatch({
        type: message.type,
        recipientEmail: message.recipient,
        userId: message.userId ?? null,
        variables: {
          actionUrl: message.actionUrl,
          recipientDisplayName: message.recipientDisplayName,
        },
        idempotencyKey: message.idempotencyKey,
        correlationId: message.correlationId,
      });
    } catch (error) {
      if (isNotificationError(error)) {
        if (
          error.code === 'TRANSPORT_UNAVAILABLE' ||
          error.code === 'CONFIGURATION' ||
          error.code === 'PROVIDER_REJECTED'
        ) {
          throw new AuthError('EMAIL_UNAVAILABLE', 'Email delivery is not available.');
        }
        if (error instanceof NotificationError && error.retryable) {
          // Queued path returns success from dispatch; unexpected retryable throw.
          throw new AuthError('EMAIL_UNAVAILABLE', 'Email delivery is temporarily unavailable.');
        }
        throw new AuthError('EMAIL_UNAVAILABLE', 'Email delivery failed.');
      }
      throw error;
    }
  }
}
