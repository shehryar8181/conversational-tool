import { getOptionalEnv } from './runtime-config.js';

/**
 * Internal checkout plan identifiers allowed by the server catalog (M59).
 * These are not Paddle Price IDs and must never be treated as prices.
 */
export const CHECKOUT_PLAN_IDS = ['pro'] as const;

export type CheckoutPlanId = (typeof CHECKOUT_PLAN_IDS)[number];

export type PaddleBillingEnvironment = 'sandbox';

export interface PaddleBillingConfig {
  /**
   * True when sandbox credentials, webhook secret, client token, and at least
   * one catalog Price ID are present and environment is sandbox.
   */
  readonly checkoutEnabled: boolean;
  /** Human-readable reason when checkout is unavailable (safe for clients). */
  readonly unavailableReason: string | null;
  /** Always sandbox for M59; live mode is rejected. */
  readonly environment: PaddleBillingEnvironment;
  /** Server-only API key; null when unconfigured. Never log. */
  readonly apiKey: string | null;
  /** Notification-destination secret; null when unconfigured. Never log. */
  readonly webhookSecret: string | null;
  /** Public client-side token for Paddle.js; null when unconfigured. */
  readonly clientToken: string | null;
  /** Server-controlled map of internal plan id → configured Paddle Price ID. */
  readonly priceIds: Readonly<Partial<Record<CheckoutPlanId, string>>>;
}

function isCheckoutPlanId(value: string): value is CheckoutPlanId {
  return (CHECKOUT_PLAN_IDS as readonly string[]).includes(value);
}

function parsePriceId(raw: string | undefined): string | undefined {
  if (!raw) {
    return undefined;
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return undefined;
  }
  // Paddle Price IDs are opaque provider strings (typically pri_…).
  if (trimmed.length > 128) {
    throw new Error('Paddle Price ID configuration is invalid.');
  }
  return trimmed;
}

/**
 * Load Paddle Billing configuration (M59 sandbox checkout).
 * Missing configuration yields checkoutEnabled=false — the API remains bootable.
 * Live / production Paddle environment is never accepted in M59.
 */
export function loadPaddleBillingConfig(): PaddleBillingConfig {
  const apiKey = getOptionalEnv('PADDLE_API_KEY')?.trim() || null;
  const webhookSecret = getOptionalEnv('PADDLE_WEBHOOK_SECRET')?.trim() || null;
  const clientToken = getOptionalEnv('PADDLE_CLIENT_TOKEN')?.trim() || null;
  const environmentRaw = (getOptionalEnv('PADDLE_ENVIRONMENT') ?? 'sandbox').trim().toLowerCase();

  const priceIds: Partial<Record<CheckoutPlanId, string>> = {};
  const proPrice = parsePriceId(getOptionalEnv('PADDLE_PRICE_ID_PRO'));
  if (proPrice) {
    priceIds.pro = proPrice;
  }

  const anySecretConfigured = Boolean(apiKey || webhookSecret || clientToken || Object.keys(priceIds).length);

  if (environmentRaw !== 'sandbox') {
    return {
      checkoutEnabled: false,
      unavailableReason:
        'Paddle checkout is disabled because only sandbox mode is supported in this release.',
      environment: 'sandbox',
      apiKey: null,
      webhookSecret: null,
      clientToken: null,
      priceIds: {},
    };
  }

  const catalogConfigured = Object.keys(priceIds).length > 0;
  const secretsComplete = Boolean(apiKey && webhookSecret && clientToken);

  if (!anySecretConfigured) {
    return {
      checkoutEnabled: false,
      unavailableReason: 'Paddle checkout is not configured.',
      environment: 'sandbox',
      apiKey: null,
      webhookSecret: null,
      clientToken: null,
      priceIds: {},
    };
  }

  if (!secretsComplete || !catalogConfigured) {
    return {
      checkoutEnabled: false,
      unavailableReason:
        'Paddle sandbox configuration is incomplete. Checkout requires API key, webhook secret, client token, and at least one Price ID.',
      environment: 'sandbox',
      // Keep secrets in memory only when present so webhook verification can still
      // be tested in partial setups; checkout creation remains disabled.
      apiKey,
      webhookSecret,
      clientToken,
      priceIds,
    };
  }

  return {
    checkoutEnabled: true,
    unavailableReason: null,
    environment: 'sandbox',
    apiKey,
    webhookSecret,
    clientToken,
    priceIds,
  };
}

export function resolveConfiguredPriceId(
  config: PaddleBillingConfig,
  planId: string,
): string | null {
  if (!isCheckoutPlanId(planId)) {
    return null;
  }
  return config.priceIds[planId] ?? null;
}

export function isCheckoutPlanIdValue(value: string): value is CheckoutPlanId {
  return isCheckoutPlanId(value);
}
