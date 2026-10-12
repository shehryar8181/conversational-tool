import type { AuthEmailMessage } from './auth-email-message.js';
import type { AuthEmailSender } from './auth-email-sender.js';

/**
 * In-memory sender for tests. Captures messages only inside the test process.
 */
export class FakeEmailSender implements AuthEmailSender {
  readonly name = 'fake';
  readonly messages: AuthEmailMessage[] = [];

  async send(message: AuthEmailMessage): Promise<void> {
    const text =
      message.text ??
      (message.type === 'password_reset'
        ? `Reset your password using this link: ${message.actionUrl}`
        : `Verify your email using this link: ${message.actionUrl}`);
    this.messages.push({
      type: message.type,
      recipient: message.recipient,
      actionUrl: message.actionUrl,
      userId: message.userId,
      recipientDisplayName: message.recipientDisplayName,
      idempotencyKey: message.idempotencyKey,
      subject:
        message.subject ??
        (message.type === 'password_reset' ? 'Reset your password' : 'Verify your email'),
      text,
      html: message.html,
      correlationId: message.correlationId,
    });
  }

  clear(): void {
    this.messages.length = 0;
  }

  findByType(type: AuthEmailMessage['type']): AuthEmailMessage[] {
    return this.messages.filter((message) => message.type === type);
  }
}
