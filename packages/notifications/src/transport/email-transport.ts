export type EmailSendOutcome = 'provider_accepted';

export interface EmailSendRequest {
  readonly to: string;
  readonly from: string;
  readonly subject: string;
  readonly text: string;
  readonly html: string;
  /** Correlation for provider logs — never include tokens. */
  readonly correlationId?: string;
}

export interface EmailSendResult {
  readonly outcome: EmailSendOutcome;
  readonly provider: string;
  readonly providerMessageId: string | null;
}

export interface EmailTransport {
  readonly name: string;
  send(request: EmailSendRequest): Promise<EmailSendResult>;
}
