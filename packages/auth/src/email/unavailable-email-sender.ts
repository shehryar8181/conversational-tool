import { AuthError } from '../errors/auth-error.js';
import type { AuthEmailMessage } from './auth-email-message.js';
import type { AuthEmailSender } from './auth-email-sender.js';

/**
 * Development / default sender that never pretends delivery succeeded.
 */
export class UnavailableEmailSender implements AuthEmailSender {
  readonly name = 'unavailable';

  async send(_message: AuthEmailMessage): Promise<void> {
    throw new AuthError(
      'EMAIL_UNAVAILABLE',
      'Email delivery is not available. Configure a transactional email provider before using verification or password-reset delivery.',
    );
  }
}
