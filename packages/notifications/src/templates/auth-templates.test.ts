import { describe, expect, it } from 'vitest';

import { NotificationError } from '../errors/notification-error.js';
import { escapeHtml } from '../security/escape.js';
import { renderAuthEmailTemplate } from './auth-templates.js';

describe('auth email templates (M47)', () => {
  const origins = ['http://localhost:3001', 'http://localhost:3000'];

  it('renders plain text and escaped HTML for verification', () => {
    const rendered = renderAuthEmailTemplate({
      type: 'email_verification',
      allowedLinkOrigins: origins,
      variables: {
        actionUrl: 'http://localhost:3001/api/v1/auth/verify-email?token=abc',
        recipientDisplayName: 'Alex <script>',
      },
    });

    expect(rendered.subject).toMatch(/Verify your email/i);
    expect(rendered.text).toContain('http://localhost:3001/api/v1/auth/verify-email?token=abc');
    expect(rendered.html).toContain(escapeHtml('Alex <script>'));
    expect(rendered.html).not.toContain('<script>');
    expect(rendered.html).toContain('Verify email');
  });

  it('rejects untrusted action URL origins', () => {
    expect(() =>
      renderAuthEmailTemplate({
        type: 'password_reset',
        allowedLinkOrigins: origins,
        variables: { actionUrl: 'https://evil.example/reset?token=x' },
      }),
    ).toThrow(NotificationError);
  });

  it('rejects CR/LF in display names', () => {
    expect(() =>
      renderAuthEmailTemplate({
        type: 'password_reset',
        allowedLinkOrigins: origins,
        variables: {
          actionUrl: 'http://localhost:3001/reset',
          recipientDisplayName: 'Evil\r\nBcc: attacker@example.com',
        },
      }),
    ).toThrow(NotificationError);
  });
});
