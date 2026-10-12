import { randomUUID } from 'node:crypto';

import type { EmailSendRequest, EmailSendResult, EmailTransport } from './email-transport.js';

/**
 * In-process transport for tests/dev. Accepts messages without contacting a mailbox.
 * Result is provider_accepted for this fake provider — not recipient delivery confirmation.
 */
export class MemoryEmailTransport implements EmailTransport {
  readonly name = 'memory';
  readonly messages: EmailSendRequest[] = [];

  async send(request: EmailSendRequest): Promise<EmailSendResult> {
    this.messages.push({
      to: request.to,
      from: request.from,
      subject: request.subject,
      text: request.text,
      html: request.html,
      correlationId: request.correlationId,
    });
    return {
      outcome: 'provider_accepted',
      provider: this.name,
      providerMessageId: `memory:${randomUUID()}`,
    };
  }

  clear(): void {
    this.messages.length = 0;
  }
}
