import type { EmailConfig } from '@project/config';

import { MemoryEmailTransport } from './memory-email-transport.js';
import { SmtpEmailTransport } from './smtp-email-transport.js';
import type { EmailTransport } from './email-transport.js';
import { UnavailableEmailTransport } from './unavailable-email-transport.js';

export function createEmailTransport(config: EmailConfig): EmailTransport {
  switch (config.transport) {
    case 'smtp':
      return new SmtpEmailTransport(config);
    case 'memory':
      return new MemoryEmailTransport();
    case 'unavailable':
    default:
      return new UnavailableEmailTransport();
  }
}
