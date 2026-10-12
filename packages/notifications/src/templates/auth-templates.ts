import { z } from 'zod';

import {
  NOTIFICATION_CATALOG,
  type NotificationType,
} from '../catalog/notification-types.js';
import { NotificationError } from '../errors/notification-error.js';
import { assertTrustedActionUrl } from '../security/action-url.js';
import { assertSafeHeaderValue, escapeHtml } from '../security/escape.js';

export const PRODUCT_EMAIL_NAME = 'Interview AI Assistant';

const authVariablesSchema = z
  .object({
    actionUrl: z.string().min(1).max(2_048),
    recipientDisplayName: z.string().min(1).max(120).optional(),
  })
  .strict();

export type AuthEmailVariables = z.infer<typeof authVariablesSchema>;

export interface RenderedEmail {
  readonly templateId: string;
  readonly subject: string;
  readonly text: string;
  readonly html: string;
  readonly variables: AuthEmailVariables;
}

function subjectFor(type: NotificationType): string {
  switch (type) {
    case 'email_verification':
      return `Verify your email for ${PRODUCT_EMAIL_NAME}`;
    case 'password_reset':
      return `Reset your ${PRODUCT_EMAIL_NAME} password`;
    default: {
      const _exhaustive: never = type;
      return _exhaustive;
    }
  }
}

function textBody(type: NotificationType, actionUrl: string, name?: string): string {
  const greeting = name ? `Hi ${name},` : 'Hi,';
  if (type === 'email_verification') {
    return [
      greeting,
      '',
      `Confirm your email address for ${PRODUCT_EMAIL_NAME} by opening this link:`,
      actionUrl,
      '',
      'If you did not create an account, you can ignore this message.',
      'This link expires according to the account security settings.',
    ].join('\n');
  }
  return [
    greeting,
    '',
    `Reset your ${PRODUCT_EMAIL_NAME} password by opening this link:`,
    actionUrl,
    '',
    'If you did not request a password reset, you can ignore this message.',
    'This link is single-use and expires according to the account security settings.',
  ].join('\n');
}

function htmlBody(type: NotificationType, actionUrl: string, name?: string): string {
  const greeting = name ? `Hi ${escapeHtml(name)},` : 'Hi,';
  const safeUrl = escapeHtml(actionUrl);
  const intro =
    type === 'email_verification'
      ? `Confirm your email address for ${escapeHtml(PRODUCT_EMAIL_NAME)}.`
      : `Reset your ${escapeHtml(PRODUCT_EMAIL_NAME)} password.`;
  const cta = type === 'email_verification' ? 'Verify email' : 'Reset password';
  const ignore =
    type === 'email_verification'
      ? 'If you did not create an account, you can ignore this message.'
      : 'If you did not request a password reset, you can ignore this message.';

  return [
    '<!DOCTYPE html>',
    '<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${escapeHtml(subjectFor(type))}</title></head>`,
    '<body style="margin:0;padding:24px;font-family:Georgia,serif;background:#f7f7f5;color:#1a1a1a;">',
    '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e5e5e0;border-radius:8px;">',
    '<tr><td style="padding:28px 28px 8px;font-size:20px;font-weight:600;">',
    escapeHtml(PRODUCT_EMAIL_NAME),
    '</td></tr>',
    `<tr><td style="padding:8px 28px;font-size:16px;line-height:1.5;">${greeting}</td></tr>`,
    `<tr><td style="padding:8px 28px;font-size:16px;line-height:1.5;">${intro}</td></tr>`,
    '<tr><td style="padding:20px 28px;">',
    `<a href="${safeUrl}" style="display:inline-block;padding:12px 18px;background:#0f766e;color:#ffffff;text-decoration:none;border-radius:6px;font-size:15px;">${escapeHtml(cta)}</a>`,
    '</td></tr>',
    `<tr><td style="padding:8px 28px 4px;font-size:13px;line-height:1.5;color:#555;">Or paste this link into your browser:<br><span style="word-break:break-all;">${safeUrl}</span></td></tr>`,
    `<tr><td style="padding:8px 28px 28px;font-size:13px;line-height:1.5;color:#555;">${ignore}<br>This link expires according to account security settings. Completing the link is required before the account change takes effect.</td></tr>`,
    '</table></body></html>',
  ].join('');
}

export function renderAuthEmailTemplate(input: {
  readonly type: NotificationType;
  readonly variables: unknown;
  readonly allowedLinkOrigins: readonly string[];
}): RenderedEmail {
  const definition = NOTIFICATION_CATALOG[input.type];
  const parsed = authVariablesSchema.safeParse(input.variables);
  if (!parsed.success) {
    throw new NotificationError('INVALID_VARIABLES', 'Notification template variables are invalid.', {
      retryable: false,
    });
  }

  const actionUrl = assertTrustedActionUrl(parsed.data.actionUrl, input.allowedLinkOrigins);

  let name: string | undefined;
  let subject: string;
  try {
    name = parsed.data.recipientDisplayName
      ? assertSafeHeaderValue(parsed.data.recipientDisplayName, 'recipientDisplayName')
      : undefined;
    subject = assertSafeHeaderValue(subjectFor(input.type), 'subject');
  } catch {
    throw new NotificationError('HEADER_INJECTION', 'Email header value is invalid.', {
      retryable: false,
    });
  }

  return {
    templateId: definition.templateId,
    subject,
    text: textBody(input.type, actionUrl, name),
    html: htmlBody(input.type, actionUrl, name),
    variables: { actionUrl, recipientDisplayName: name },
  };
}
