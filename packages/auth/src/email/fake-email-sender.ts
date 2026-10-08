import type { AuthEmailMessage } from './auth-email-message.js';
import type { AuthEmailSender } from './auth-email-sender.js';

/**
 * In-memory sender for tests. Captures messages only inside the test process.
 */
export class FakeEmailSender implements AuthEmailSender {
  readonly name = 'fake';
  readonly messages: AuthEmailMessage[] = [];

  async send(message: AuthEmailMessage): Promise<void> {
    this.messages.push({
      type: message.type,
      recipient: message.recipient,
      subject: message.subject,
      text: message.text,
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
