import { NotificationError } from '../errors/notification-error.js';
import type { EmailSendRequest, EmailSendResult, EmailTransport } from './email-transport.js';

export class UnavailableEmailTransport implements EmailTransport {
  readonly name = 'unavailable';

  async send(_request: EmailSendRequest): Promise<EmailSendResult> {
    throw new NotificationError(
      'TRANSPORT_UNAVAILABLE',
      'Email delivery is not configured. Set EMAIL_TRANSPORT and provider credentials before enabling AUTH_EMAIL_DELIVERY_ENABLED.',
      { retryable: false },
    );
  }
}
