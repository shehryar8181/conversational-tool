export type AuthEmailMessageType = 'email_verification' | 'password_reset';

export interface AuthEmailMessage {
  type: AuthEmailMessageType;
  recipient: string;
  subject: string;
  text: string;
  html?: string;
  /** Correlation id for logs — never include tokens or secrets. */
  correlationId?: string;
}
