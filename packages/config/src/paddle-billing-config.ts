import { getOptionalEnv } from './runtime-config.js';

/**
 * Internal checkout plan identifiers allowed by the server catalog (M59).
 * These are not Paddle Price IDs and must never be treated as prices.
 */
export const CHECKOUT_PLAN_IDS = ['pro'] as const;

export type CheckoutPlanId = (typeof CHECKOUT_PLAN_IDS)[number];

/** Active Paddle API environment for the API process. */
export type PaddleBillingEnvironment = 'sandbox' | 'production';

export interface PaddleBillingConfig {
  /**
   * True when checkout may create provider transactions.
   * Live checkout requires explicit PADDLE_ALLOW_LIVE_CHECKOUT=1 (M62).
   */
  readonly checkoutEnabled: boolean;
  /** Human-readable reason when checkout is unavailable (safe for clients). */
  readonly unavailableReason: string | null;
  readonly environment: PaddleBillingEnvironment;
  /**
   * True when operator set PADDLE_ALLOW_LIVE_CHECKOUT=1.
   * Does not by itself enable checkout — M61 approval attestation is also required.
   */
  readonly liveCheckoutAuthorized: boolean;
  /**
   * True when operator attested M61 productionBillingApproved via
   * PADDLE_PRODUCTION_BILLING_APPROVED=1. Must never be set while the M61 artifact is false.
   */
  readonly productionBillingApprovedAttestation: boolean;
  /** Server-only API key; null when unconfigured. Never log. */
  readonly apiKey: string | null;
  /** Notification-destination secret; null when unconfigured. Never log. */
  readonly webhookSecret: string | null;
  /** Public client-side token for Paddle.js; null when unconfigured. */
  readonly clientToken: string | null;
  /** Server-controlled map of internal plan id → configured Paddle Price ID. */
  readonly priceIds: Readonly<Partial<Record<CheckoutPlanId, string>>>;
  /** Credential environment mismatches (safe codes only). */
  readonly credentialMismatches: readonly string[];
}

export interface PaddleBillingConfigSummary {
  readonly checkoutEnabled: boolean;
  readonly unavailableReason: string | null;
  readonly environment: PaddleBillingEnvironment;
  readonly liveCheckoutAuthorized: boolean;
  readonly productionBillingApprovedAttestation: boolean;
  readonly apiKey: { readonly present: boolean; readonly length: number };
  readonly webhookSecret: { readonly present: boolean; readonly length: number };
  readonly clientToken: { readonly present: boolean; readonly length: number };
  readonly priceIdsConfigured: readonly CheckoutPlanId[];
  readonly credentialMismatches: readonly string[];
}

/** Optional live credentials used only by the M61 validation runner. */
export interface PaddleLiveValidationCredentials {
  readonly apiKey: string | null;
  readonly webhookSecret: string | null;
  readonly clientToken: string | null;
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

function parseEnvironment(raw: string): PaddleBillingEnvironment | null {
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'sandbox') {
    return 'sandbox';
  }
  if (normalized === 'production' || normalized === 'live') {
    return 'production';
  }
  return null;
}

function detectApiKeyEnvironment(apiKey: string | null): PaddleBillingEnvironment | 'unknown' | null {
  if (!apiKey) {
    return null;
  }
  if (apiKey.includes('_sdbx_') || apiKey.startsWith('pdl_sdbx_')) {
    return 'sandbox';
  }
  if (apiKey.includes('_live_') || apiKey.startsWith('pdl_live_')) {
    return 'production';
  }
  return 'unknown';
}

function detectClientTokenEnvironment(
  clientToken: string | null,
): PaddleBillingEnvironment | 'unknown' | null {
  if (!clientToken) {
    return null;
  }
  if (/sdbx|sandbox/i.test(clientToken) && !/live/i.test(clientToken)) {
    return 'sandbox';
  }
  if (/_live_|live_/i.test(clientToken)) {
    return 'production';
  }
  return 'unknown';
}

function collectCredentialMismatches(input: {
  readonly environment: PaddleBillingEnvironment;
  readonly apiKey: string | null;
  readonly clientToken: string | null;
}): string[] {
  const mismatches: string[] = [];
  const apiEnv = detectApiKeyEnvironment(input.apiKey);
  if ((apiEnv === 'sandbox' || apiEnv === 'production') && apiEnv !== input.environment) {
    mismatches.push(`apiKey_environment_mismatch:${apiEnv}`);
  }
  const tokenEnv = detectClientTokenEnvironment(input.clientToken);
  if ((tokenEnv === 'sandbox' || tokenEnv === 'production') && tokenEnv !== input.environment) {
    mismatches.push(`clientToken_environment_mismatch:${tokenEnv}`);
  }
  return mismatches;
}

function presence(value: string | null): { readonly present: boolean; readonly length: number } {
  return value ? { present: true, length: value.length } : { present: false, length: 0 };
}

/**
 * Load Paddle Billing configuration.
 * Missing configuration yields checkoutEnabled=false — the API remains bootable.
 * Production environment may load live secrets for readiness, but live checkout
 * stays disabled until BOTH PADDLE_ALLOW_LIVE_CHECKOUT=1 and
 * PADDLE_PRODUCTION_BILLING_APPROVED=1 are set after an authoritative M61 approval.
 * Neither flag alone is sufficient.
 */
export function loadPaddleBillingConfig(): PaddleBillingConfig {
  const apiKey = getOptionalEnv('PADDLE_API_KEY')?.trim() || null;
  const webhookSecret = getOptionalEnv('PADDLE_WEBHOOK_SECRET')?.trim() || null;
  const clientToken = getOptionalEnv('PADDLE_CLIENT_TOKEN')?.trim() || null;
  const environmentRaw = (getOptionalEnv('PADDLE_ENVIRONMENT') ?? 'sandbox').trim().toLowerCase();
  const liveCheckoutAuthorized =
    (getOptionalEnv('PADDLE_ALLOW_LIVE_CHECKOUT') ?? '').trim() === '1';
  const productionBillingApprovedAttestation =
    (getOptionalEnv('PADDLE_PRODUCTION_BILLING_APPROVED') ?? '').trim() === '1';

  const priceIds: Partial<Record<CheckoutPlanId, string>> = {};
  const proPrice = parsePriceId(getOptionalEnv('PADDLE_PRICE_ID_PRO'));
  if (proPrice) {
    priceIds.pro = proPrice;
  }

  const environment = parseEnvironment(environmentRaw);
  if (!environment) {
    return {
      checkoutEnabled: false,
      unavailableReason: 'Paddle environment configuration is invalid.',
      environment: 'sandbox',
      liveCheckoutAuthorized: false,
      productionBillingApprovedAttestation: false,
      apiKey: null,
      webhookSecret: null,
      clientToken: null,
      priceIds: {},
      credentialMismatches: [],
    };
  }

  const anySecretConfigured = Boolean(
    apiKey || webhookSecret || clientToken || Object.keys(priceIds).length,
  );
  const credentialMismatches = collectCredentialMismatches({
    environment,
    apiKey,
    clientToken,
  });

  if (credentialMismatches.length > 0) {
    return {
      checkoutEnabled: false,
      unavailableReason:
        'Paddle credentials do not match the configured environment. Checkout is disabled.',
      environment,
      liveCheckoutAuthorized,
      productionBillingApprovedAttestation,
      apiKey: null,
      webhookSecret: null,
      clientToken: null,
      priceIds: {},
      credentialMismatches,
    };
  }

  const catalogConfigured = Object.keys(priceIds).length > 0;
  const secretsComplete = Boolean(apiKey && webhookSecret && clientToken);

  if (!anySecretConfigured) {
    return {
      checkoutEnabled: false,
      unavailableReason: 'Paddle checkout is not configured.',
      environment,
      liveCheckoutAuthorized,
      productionBillingApprovedAttestation,
      apiKey: null,
      webhookSecret: null,
      clientToken: null,
      priceIds: {},
      credentialMismatches: [],
    };
  }

  if (!secretsComplete || !catalogConfigured) {
    return {
      checkoutEnabled: false,
      unavailableReason:
        environment === 'sandbox'
          ? 'Paddle sandbox configuration is incomplete. Checkout requires API key, webhook secret, client token, and at least one Price ID.'
          : 'Paddle live configuration is incomplete. Checkout requires API key, webhook secret, client token, and at least one Price ID.',
      environment,
      liveCheckoutAuthorized,
      productionBillingApprovedAttestation,
      // Keep secrets in memory when present so webhook verification / readiness
      // can still run; checkout creation remains disabled.
      apiKey,
      webhookSecret,
      clientToken,
      priceIds,
      credentialMismatches: [],
    };
  }

  if (environment === 'production') {
    if (!liveCheckoutAuthorized || !productionBillingApprovedAttestation) {
      return {
        checkoutEnabled: false,
        unavailableReason:
          'Paddle live checkout remains disabled until M61 productionBillingApproved is true and both PADDLE_ALLOW_LIVE_CHECKOUT=1 and PADDLE_PRODUCTION_BILLING_APPROVED=1 are set for M62 cutover.',
        environment,
        liveCheckoutAuthorized,
        productionBillingApprovedAttestation,
        apiKey,
        webhookSecret,
        clientToken,
        priceIds,
        credentialMismatches: [],
      };
    }
  }

  return {
    checkoutEnabled: true,
    unavailableReason: null,
    environment,
    liveCheckoutAuthorized,
    productionBillingApprovedAttestation,
    apiKey,
    webhookSecret,
    clientToken,
    priceIds,
    credentialMismatches: [],
  };
}

/**
 * Load optional PADDLE_LIVE_* credentials for M61 read-only validation.
 * Never falls back to sandbox PADDLE_* values.
 */
export function loadPaddleLiveValidationCredentials(): PaddleLiveValidationCredentials {
  const apiKey = getOptionalEnv('PADDLE_LIVE_API_KEY')?.trim() || null;
  const webhookSecret = getOptionalEnv('PADDLE_LIVE_WEBHOOK_SECRET')?.trim() || null;
  const clientToken = getOptionalEnv('PADDLE_LIVE_CLIENT_TOKEN')?.trim() || null;
  const priceIds: Partial<Record<CheckoutPlanId, string>> = {};
  const proPrice = parsePriceId(getOptionalEnv('PADDLE_LIVE_PRICE_ID_PRO'));
  if (proPrice) {
    priceIds.pro = proPrice;
  }
  return { apiKey, webhookSecret, clientToken, priceIds };
}

export function summarizePaddleBillingConfig(
  config: PaddleBillingConfig,
): PaddleBillingConfigSummary {
  return {
    checkoutEnabled: config.checkoutEnabled,
    unavailableReason: config.unavailableReason,
    environment: config.environment,
    liveCheckoutAuthorized: config.liveCheckoutAuthorized,
    productionBillingApprovedAttestation: config.productionBillingApprovedAttestation,
    apiKey: presence(config.apiKey),
    webhookSecret: presence(config.webhookSecret),
    clientToken: presence(config.clientToken),
    priceIdsConfigured: CHECKOUT_PLAN_IDS.filter((id) => Boolean(config.priceIds[id])),
    credentialMismatches: config.credentialMismatches,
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
