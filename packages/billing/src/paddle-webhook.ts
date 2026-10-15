import { Paddle, Environment } from '@paddle/paddle-node-sdk';

export const SUPPORTED_PADDLE_EVENT_TYPES = [
  'transaction.completed',
  'subscription.created',
  'subscription.activated',
  'subscription.updated',
  'subscription.trialing',
  'subscription.past_due',
  'subscription.paused',
  'subscription.resumed',
  'subscription.canceled',
] as const;

export type SupportedPaddleEventType = (typeof SUPPORTED_PADDLE_EVENT_TYPES)[number];

export interface VerifiedPaddleWebhookEvent {
  readonly eventId: string;
  readonly eventType: string;
  readonly occurredAt: string | null;
  readonly paddleTransactionId: string | null;
  readonly paddleSubscriptionId: string | null;
  readonly paddleCustomerId: string | null;
  readonly paddlePriceId: string | null;
  readonly subscriptionStatus: string | null;
  readonly nextBilledAt: string | null;
  readonly currentPeriodStartsAt: string | null;
  readonly currentPeriodEndsAt: string | null;
  readonly scheduledChangeAction: string | null;
  readonly scheduledChangeEffectiveAt: string | null;
  readonly canceledAt: string | null;
  readonly pausedAt: string | null;
  readonly checkoutAttemptId: string | null;
  readonly supported: boolean;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
}

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function firstPriceId(data: Record<string, unknown>): string | null {
  const items = data.items;
  if (!Array.isArray(items) || items.length === 0) {
    return null;
  }
  const first = asRecord(items[0]);
  if (!first) {
    return null;
  }
  const price = asRecord(first.price);
  return asString(first.price_id) ?? asString(price?.id);
}

function scheduledChange(data: Record<string, unknown>): {
  action: string | null;
  effectiveAt: string | null;
} {
  const change = asRecord(data.scheduled_change);
  if (!change) {
    return { action: null, effectiveAt: null };
  }
  return {
    action: asString(change.action),
    effectiveAt: asString(change.effective_at),
  };
}

function billingPeriod(data: Record<string, unknown>): {
  startsAt: string | null;
  endsAt: string | null;
} {
  const period = asRecord(data.current_billing_period);
  if (!period) {
    return { startsAt: null, endsAt: null };
  }
  return {
    startsAt: asString(period.starts_at),
    endsAt: asString(period.ends_at),
  };
}

/**
 * Verify a Paddle webhook using the official SDK signature helper.
 * `rawBody` must be the unmodified request payload string.
 *
 * Installed SDK (@paddle/paddle-node-sdk@3.10.0) applies a 5-second timestamp
 * tolerance via WebhooksValidator.MAX_VALID_TIME_DIFFERENCE.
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

  const record = asRecord(parsed);
  if (!record) {
    throw new Error('[Paddle] Webhook payload is malformed');
  }

  const eventId = asString(record.event_id);
  const eventType = asString(record.event_type);
  if (!eventId || !eventType) {
    throw new Error('[Paddle] Webhook payload is missing required event fields');
  }

  const data = asRecord(record.data);
  const customData = data ? asRecord(data.custom_data) : null;
  const checkoutAttemptId = asString(customData?.checkoutAttemptId);
  const occurredAt = asString(record.occurred_at);
  const supported = isSupportedPaddleEventType(eventType);

  if (eventType === 'transaction.completed') {
    return {
      eventId,
      eventType,
      occurredAt,
      paddleTransactionId: asString(data?.id),
      paddleSubscriptionId: asString(data?.subscription_id),
      paddleCustomerId: asString(data?.customer_id),
      paddlePriceId: data ? firstPriceId(data) : null,
      subscriptionStatus: null,
      nextBilledAt: null,
      currentPeriodStartsAt: null,
      currentPeriodEndsAt: null,
      scheduledChangeAction: null,
      scheduledChangeEffectiveAt: null,
      canceledAt: null,
      pausedAt: null,
      checkoutAttemptId,
      supported,
    };
  }

  const period = data ? billingPeriod(data) : { startsAt: null, endsAt: null };
  const scheduled = data ? scheduledChange(data) : { action: null, effectiveAt: null };

  return {
    eventId,
    eventType,
    occurredAt,
    paddleTransactionId: null,
    paddleSubscriptionId: asString(data?.id),
    paddleCustomerId: asString(data?.customer_id),
    paddlePriceId: data ? firstPriceId(data) : null,
    subscriptionStatus: asString(data?.status),
    nextBilledAt: asString(data?.next_billed_at),
    currentPeriodStartsAt: period.startsAt,
    currentPeriodEndsAt: period.endsAt,
    scheduledChangeAction: scheduled.action,
    scheduledChangeEffectiveAt: scheduled.effectiveAt,
    canceledAt: asString(data?.canceled_at),
    pausedAt: asString(data?.paused_at),
    checkoutAttemptId,
    supported,
  };
}

export function isSupportedPaddleEventType(eventType: string): eventType is SupportedPaddleEventType {
  return (SUPPORTED_PADDLE_EVENT_TYPES as readonly string[]).includes(eventType);
}
