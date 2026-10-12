import nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';

import type { EmailConfig } from '@project/config';

import { NotificationError } from '../errors/notification-error.js';
import { assertSafeHeaderValue } from '../security/escape.js';
import type { EmailSendRequest, EmailSendResult, EmailTransport } from './email-transport.js';

function isTransientSmtpError(error: unknown): boolean {
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';
  const responseCode =
    error && typeof error === 'object' && 'responseCode' in error
      ? Number((error as { responseCode?: unknown }).responseCode)
      : NaN;
  if (['ETIMEDOUT', 'ECONNRESET', 'ECONNREFUSED', 'ESOCKET', 'ECONNECTION'].includes(code)) {
    return true;
  }
  if (Number.isFinite(responseCode) && responseCode >= 400 && responseCode < 500) {
    // 4xx SMTP often transient; 5xx typically permanent for this attempt class.
    return responseCode < 500;
  }
  return false;
}

export class SmtpEmailTransport implements EmailTransport {
  readonly name = 'smtp';
  private readonly transporter: Transporter;
  private readonly fromAddress: string;

  constructor(config: EmailConfig) {
    if (!config.fromAddress) {
      throw new NotificationError('CONFIGURATION', 'EMAIL_FROM is required for SMTP transport.', {
        retryable: false,
      });
    }
    this.fromAddress = assertSafeHeaderValue(config.fromAddress, 'EMAIL_FROM');

    if (config.smtp.url) {
      this.transporter = nodemailer.createTransport(config.smtp.url);
      return;
    }

    if (!config.smtp.host) {
      throw new NotificationError(
        'CONFIGURATION',
        'EMAIL_SMTP_HOST or EMAIL_SMTP_URL is required for SMTP transport.',
        { retryable: false },
      );
    }

    this.transporter = nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.secure,
      // M49: never load local files or remote URLs from message content.
      disableFileAccess: true,
      disableUrlAccess: true,
      auth:
        config.smtp.user && config.smtp.password
          ? { user: config.smtp.user, pass: config.smtp.password }
          : undefined,
    });
  }

  async send(request: EmailSendRequest): Promise<EmailSendResult> {
    const to = assertSafeHeaderValue(request.to, 'to');
    const subject = assertSafeHeaderValue(request.subject, 'subject');
    const from = assertSafeHeaderValue(request.from || this.fromAddress, 'from');

    try {
      const info = await this.transporter.sendMail({
        from,
        to,
        subject,
        text: request.text,
        html: request.html,
        disableFileAccess: true,
        disableUrlAccess: true,
      });

      return {
        outcome: 'provider_accepted',
        provider: this.name,
        providerMessageId: typeof info.messageId === 'string' ? info.messageId.slice(0, 191) : null,
      };
    } catch (error) {
      if (isTransientSmtpError(error)) {
        throw new NotificationError(
          'PROVIDER_TRANSIENT',
          'SMTP provider returned a transient failure.',
          { retryable: true, cause: error },
        );
      }
      throw new NotificationError('PROVIDER_REJECTED', 'SMTP provider rejected the message.', {
        retryable: false,
        cause: error,
      });
    }
  }
}
