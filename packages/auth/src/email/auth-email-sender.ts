import type { AuthEmailMessage } from './auth-email-message.js';

/**
 * Transactional authentication email delivery abstraction.
 * Production providers are implemented in a later email milestone.
 */
export interface AuthEmailSender {
  readonly name: string;
  send(message: AuthEmailMessage): Promise<void>;
}
