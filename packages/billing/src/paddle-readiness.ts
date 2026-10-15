/**
 * M61 — read-only Paddle API readiness helpers.
 * Never create transactions, subscriptions, refunds, or catalog mutations.
 */

import { Environment, Paddle } from '@paddle/paddle-node-sdk';

import type { PaddleProviderEnvironment } from './paddle-environment.js';

export type PaddleReadinessErrorClass =
  | 'missing_credentials'
  | 'invalid_credentials'
  | 'forbidden'
  | 'network'
  | 'not_found'
  | 'mismatch'
  | 'unknown';

export interface PaddleApiAuthResult {
  readonly ok: boolean;
  readonly environment: PaddleProviderEnvironment;
  readonly eventTypeCount: number | null;
  readonly errorClass: PaddleReadinessErrorClass | null;
  readonly detail: string;
}

export interface PaddlePriceReadinessResult {
  readonly ok: boolean;
  readonly priceIdConfigured: boolean;
  readonly priceFound: boolean;
  readonly currencyCode: string | null;
  readonly billingInterval: string | null;
  readonly productId: string | null;
  readonly status: string | null;
  readonly errorClass: PaddleReadinessErrorClass | null;
  readonly detail: string;
}

export interface PaddleNotificationSettingsResult {
  readonly ok: boolean;
  readonly destinationCount: number | null;
  readonly errorClass: PaddleReadinessErrorClass | null;
  readonly detail: string;
}

function toSdkEnvironment(environment: PaddleProviderEnvironment): Environment {
  return environment === 'production' ? Environment.production : Environment.sandbox;
}

function classifyProviderError(error: unknown): {
  readonly errorClass: PaddleReadinessErrorClass;
  readonly detail: string;
} {
  const message = error instanceof Error ? error.message : 'unknown_error';
  if (/timeout|ETIMEDOUT|ECONNRESET|ENOTFOUND|network|fetch failed/i.test(message)) {
    return { errorClass: 'network', detail: 'Provider network failure.' };
  }
  if (/401|unauthorized|authentication|invalid.+key/i.test(message)) {
    return { errorClass: 'invalid_credentials', detail: 'Provider rejected authentication.' };
  }
  if (/403|forbidden|permission/i.test(message)) {
    return { errorClass: 'forbidden', detail: 'Provider permission denied.' };
  }
  if (/404|not found/i.test(message)) {
    return { errorClass: 'not_found', detail: 'Provider resource not found.' };
  }
  return { errorClass: 'unknown', detail: 'Provider request failed.' };
}

function createReadOnlyClient(apiKey: string, environment: PaddleProviderEnvironment): Paddle {
  return new Paddle(apiKey, { environment: toSdkEnvironment(environment) });
}

/**
 * GET-equivalent authentication probe via official event-types listing.
 * Does not create or mutate any billing entities.
 */
export async function probePaddleApiAuthentication(input: {
  readonly apiKey: string | null;
  readonly environment: PaddleProviderEnvironment;
}): Promise<PaddleApiAuthResult> {
  if (!input.apiKey) {
    return {
      ok: false,
      environment: input.environment,
      eventTypeCount: null,
      errorClass: 'missing_credentials',
      detail: 'API key is not configured for the selected environment.',
    };
  }

  try {
    const paddle = createReadOnlyClient(input.apiKey, input.environment);
    // Official SDK returns Promise<EventType[]> for event-types (auth probe).
    const eventTypes = await paddle.eventTypes.list();
    const count = Array.isArray(eventTypes) ? eventTypes.length : 0;
    return {
      ok: true,
      environment: input.environment,
      eventTypeCount: count,
      errorClass: null,
      detail: 'Authenticated against the selected Paddle API environment.',
    };
  } catch (error) {
    const classified = classifyProviderError(error);
    return {
      ok: false,
      environment: input.environment,
      eventTypeCount: null,
      errorClass: classified.errorClass,
      detail: classified.detail,
    };
  }
}

/**
 * Read-only price lookup for a configured Price ID.
 */
export async function probePaddlePrice(input: {
  readonly apiKey: string | null;
  readonly environment: PaddleProviderEnvironment;
  readonly priceId: string | null;
}): Promise<PaddlePriceReadinessResult> {
  if (!input.apiKey) {
    return {
      ok: false,
      priceIdConfigured: Boolean(input.priceId),
      priceFound: false,
      currencyCode: null,
      billingInterval: null,
      productId: null,
      status: null,
      errorClass: 'missing_credentials',
      detail: 'API key is not configured for the selected environment.',
    };
  }
  if (!input.priceId) {
    return {
      ok: false,
      priceIdConfigured: false,
      priceFound: false,
      currencyCode: null,
      billingInterval: null,
      productId: null,
      status: null,
      errorClass: 'missing_credentials',
      detail: 'No Price ID is configured for the selected environment.',
    };
  }

  try {
    const paddle = createReadOnlyClient(input.apiKey, input.environment);
    const price = await paddle.prices.get(input.priceId);
    const billingCycle = price.billingCycle as
      | { interval?: string | null; frequency?: number | null }
      | null
      | undefined;
    return {
      ok: true,
      priceIdConfigured: true,
      priceFound: true,
      currencyCode: typeof price.unitPrice?.currencyCode === 'string' ? price.unitPrice.currencyCode : null,
      billingInterval: billingCycle?.interval ?? (price.billingCycle ? 'custom' : 'one_time'),
      productId: typeof price.productId === 'string' ? price.productId : null,
      status: typeof price.status === 'string' ? price.status : null,
      errorClass: null,
      detail: 'Configured Price ID exists in the selected Paddle environment.',
    };
  } catch (error) {
    const classified = classifyProviderError(error);
    return {
      ok: false,
      priceIdConfigured: true,
      priceFound: false,
      currencyCode: null,
      billingInterval: null,
      productId: null,
      status: null,
      errorClass: classified.errorClass,
      detail: classified.detail,
    };
  }
}

/**
 * Read-only notification-destination listing (no secrets returned).
 */
export async function probePaddleNotificationSettings(input: {
  readonly apiKey: string | null;
  readonly environment: PaddleProviderEnvironment;
}): Promise<PaddleNotificationSettingsResult> {
  if (!input.apiKey) {
    return {
      ok: false,
      destinationCount: null,
      errorClass: 'missing_credentials',
      detail: 'API key is not configured for the selected environment.',
    };
  }

  try {
    const paddle = createReadOnlyClient(input.apiKey, input.environment);
    // Official SDK returns Promise<NotificationSettings[]> (no secrets in entities used here).
    const settings = await paddle.notificationSettings.list();
    const count = Array.isArray(settings) ? settings.length : 0;
    return {
      ok: true,
      destinationCount: count,
      errorClass: null,
      detail:
        count > 0
          ? 'Notification destinations are present in the selected environment.'
          : 'No notification destinations were returned for the selected environment.',
    };
  } catch (error) {
    const classified = classifyProviderError(error);
    return {
      ok: false,
      destinationCount: null,
      errorClass: classified.errorClass,
      detail: classified.detail,
    };
  }
}
