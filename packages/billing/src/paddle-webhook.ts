import { Paddle, Environment } from '@paddle/paddle-node-sdk';

export type SupportedPaddleEventType = 'transaction.completed';

export interface VerifiedPaddleWebhookEvent {
  readonly eventId: string;
  readonly eventType: string;
  readonly paddleTransactionId: string | null;
  readonly checkoutAttemptId: string | null;
  readonly supported: boolean;
}

/**
 * Verify a Paddle webhook using the official SDK signature helper.
 * `rawBody` must be the unmodified request payload string.
 *
 * Installed SDK (@paddle/paddle-node-sdk@3.10.0) applies a 5-second timestamp
 * tolerance via WebhooksValidator.MAX_VALID_TIME_DIFFERENCE.
 *
 * After cryptographic verification we parse only the correlation fields needed
 * for M59. Full entity hydration via `unmarshal` requires complete Paddle
 * object graphs; we deliberately avoid treating unverified JSON as authority.
 */
export async function verifyPaddleWebhookEvent(input: {
  readonly rawBody: string;
  readonly signatureHeader: string;
  readonly webhookSecret: string;
}): Promise<VerifiedPaddleWebhookEvent> {
  const paddle = new Paddle('webhook-verify-only', {
    environment: Environment.sandbox,
  });

  const isValid = await paddle.webhooks.isSignatureValid(
    input.rawBody,
    input.webhookSecret,
    input.signatureHeader,
  );
  if (!isValid) {
    throw new Error('[Paddle] Webhook signature verification failed');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(input.rawBody) as unknown;
  } catch {
    throw new Error('[Paddle] Webhook payload is not valid JSON');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('[Paddle] Webhook payload is malformed');
  }

  const record = parsed as Record<string, unknown>;
  const eventId = typeof record.event_id === 'string' ? record.event_id : null;
  const eventType = typeof record.event_type === 'string' ? record.event_type : null;
  if (!eventId || !eventType) {
    throw new Error('[Paddle] Webhook payload is missing required event fields');
  }

  const data =
    record.data && typeof record.data === 'object'
      ? (record.data as Record<string, unknown>)
      : null;
  const paddleTransactionId = data && typeof data.id === 'string' ? data.id : null;

  const customData =
    data?.custom_data && typeof data.custom_data === 'object'
      ? (data.custom_data as Record<string, unknown>)
      : null;
  const checkoutAttemptId =
    customData && typeof customData.checkoutAttemptId === 'string'
      ? customData.checkoutAttemptId
      : null;

  return {
    eventId,
    eventType,
    paddleTransactionId,
    checkoutAttemptId,
    supported: eventType === 'transaction.completed',
  };
}

export function isSupportedPaddleEventType(eventType: string): eventType is SupportedPaddleEventType {
  return eventType === 'transaction.completed';
}
