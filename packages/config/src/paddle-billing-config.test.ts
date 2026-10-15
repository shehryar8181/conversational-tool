import { afterEach, describe, expect, it } from 'vitest';

import {
  loadPaddleBillingConfig,
  loadPaddleLiveValidationCredentials,
  resolveConfiguredPriceId,
  summarizePaddleBillingConfig,
} from './paddle-billing-config.js';

const KEYS = [
  'PADDLE_API_KEY',
  'PADDLE_ENVIRONMENT',
  'PADDLE_WEBHOOK_SECRET',
  'PADDLE_CLIENT_TOKEN',
  'PADDLE_PRICE_ID_PRO',
  'PADDLE_ALLOW_LIVE_CHECKOUT',
  'PADDLE_PRODUCTION_BILLING_APPROVED',
  'PADDLE_LIVE_API_KEY',
  'PADDLE_LIVE_WEBHOOK_SECRET',
  'PADDLE_LIVE_CLIENT_TOKEN',
  'PADDLE_LIVE_PRICE_ID_PRO',
] as const;

const originals: Record<string, string | undefined> = {};

afterEach(() => {
  for (const key of KEYS) {
    if (originals[key] === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = originals[key];
    }
  }
});

function snapshotEnv(): void {
  for (const key of KEYS) {
    originals[key] = process.env[key];
    delete process.env[key];
  }
}

describe('loadPaddleBillingConfig', () => {
  it('disables checkout when unconfigured', () => {
    snapshotEnv();
    const config = loadPaddleBillingConfig();
    expect(config.checkoutEnabled).toBe(false);
    expect(config.environment).toBe('sandbox');
    expect(config.unavailableReason).toMatch(/not configured/i);
  });

  it('loads production secrets without enabling live checkout by default', () => {
    snapshotEnv();
    process.env.PADDLE_ENVIRONMENT = 'production';
    process.env.PADDLE_API_KEY = 'pdl_live_apikey_01abcdefghijklmnopqrstuvwxyz_ABCDEFGHIJKLMNOPQRSTUV_XYZ';
    process.env.PADDLE_WEBHOOK_SECRET = 'pdl_ntfsec_live_test';
    process.env.PADDLE_CLIENT_TOKEN = 'live_client_token';
    process.env.PADDLE_PRICE_ID_PRO = 'pri_01live';
    const config = loadPaddleBillingConfig();
    expect(config.environment).toBe('production');
    expect(config.checkoutEnabled).toBe(false);
    expect(config.apiKey).toBeTruthy();
    expect(config.liveCheckoutAuthorized).toBe(false);
    expect(config.productionBillingApprovedAttestation).toBe(false);
    expect(config.unavailableReason).toMatch(/live checkout remains disabled/i);
  });

  it('does not enable live checkout with only PADDLE_ALLOW_LIVE_CHECKOUT=1', () => {
    snapshotEnv();
    process.env.PADDLE_ENVIRONMENT = 'production';
    process.env.PADDLE_API_KEY = 'pdl_live_apikey_01abcdefghijklmnopqrstuvwxyz_ABCDEFGHIJKLMNOPQRSTUV_XYZ';
    process.env.PADDLE_WEBHOOK_SECRET = 'pdl_ntfsec_live_test';
    process.env.PADDLE_CLIENT_TOKEN = 'live_client_token';
    process.env.PADDLE_PRICE_ID_PRO = 'pri_01live';
    process.env.PADDLE_ALLOW_LIVE_CHECKOUT = '1';
    const config = loadPaddleBillingConfig();
    expect(config.liveCheckoutAuthorized).toBe(true);
    expect(config.productionBillingApprovedAttestation).toBe(false);
    expect(config.checkoutEnabled).toBe(false);
  });

  it('enables live checkout only when both M62 activation flags are set', () => {
    snapshotEnv();
    process.env.PADDLE_ENVIRONMENT = 'production';
    process.env.PADDLE_API_KEY = 'pdl_live_apikey_01abcdefghijklmnopqrstuvwxyz_ABCDEFGHIJKLMNOPQRSTUV_XYZ';
    process.env.PADDLE_WEBHOOK_SECRET = 'pdl_ntfsec_live_test';
    process.env.PADDLE_CLIENT_TOKEN = 'live_client_token';
    process.env.PADDLE_PRICE_ID_PRO = 'pri_01live';
    process.env.PADDLE_ALLOW_LIVE_CHECKOUT = '1';
    process.env.PADDLE_PRODUCTION_BILLING_APPROVED = '1';
    const config = loadPaddleBillingConfig();
    expect(config.checkoutEnabled).toBe(true);
    expect(config.liveCheckoutAuthorized).toBe(true);
    expect(config.productionBillingApprovedAttestation).toBe(true);
  });

  it('rejects sandbox environment with live API key prefix', () => {
    snapshotEnv();
    process.env.PADDLE_ENVIRONMENT = 'sandbox';
    process.env.PADDLE_API_KEY = 'pdl_live_apikey_01abcdefghijklmnopqrstuvwxyz_ABCDEFGHIJKLMNOPQRSTUV_XYZ';
    process.env.PADDLE_WEBHOOK_SECRET = 'whsec_test';
    process.env.PADDLE_CLIENT_TOKEN = 'test_client';
    process.env.PADDLE_PRICE_ID_PRO = 'pri_test';
    const config = loadPaddleBillingConfig();
    expect(config.checkoutEnabled).toBe(false);
    expect(config.apiKey).toBeNull();
    expect(config.credentialMismatches.length).toBeGreaterThan(0);
    expect(config.unavailableReason).toMatch(/do not match/i);
  });

  it('enables sandbox checkout only when secrets and catalog are complete', () => {
    snapshotEnv();
    process.env.PADDLE_ENVIRONMENT = 'sandbox';
    process.env.PADDLE_API_KEY = 'pdl_sdbx_apikey_01abcdefghijklmnopqrstuvwxyz_ABCDEFGHIJKLMNOPQRSTUV_XYZ';
    process.env.PADDLE_WEBHOOK_SECRET = 'test_webhook_secret';
    process.env.PADDLE_CLIENT_TOKEN = 'test_client_token';
    process.env.PADDLE_PRICE_ID_PRO = 'pri_01sandbox';
    const config = loadPaddleBillingConfig();
    expect(config.checkoutEnabled).toBe(true);
    expect(config.priceIds.pro).toBe('pri_01sandbox');
    expect(resolveConfiguredPriceId(config, 'pro')).toBe('pri_01sandbox');
    expect(resolveConfiguredPriceId(config, 'enterprise')).toBeNull();
    const summary = summarizePaddleBillingConfig(config);
    expect(summary.apiKey.present).toBe(true);
    expect(JSON.stringify(summary)).not.toContain(config.apiKey!);
  });

  it('keeps checkout disabled when catalog Price ID is missing', () => {
    snapshotEnv();
    process.env.PADDLE_API_KEY = 'test_api_key';
    process.env.PADDLE_WEBHOOK_SECRET = 'test_webhook_secret';
    process.env.PADDLE_CLIENT_TOKEN = 'test_client_token';
    const config = loadPaddleBillingConfig();
    expect(config.checkoutEnabled).toBe(false);
    expect(config.unavailableReason).toMatch(/incomplete/i);
  });

  it('does not inherit sandbox secrets into live validation credentials', () => {
    snapshotEnv();
    process.env.PADDLE_API_KEY = 'sandbox_key';
    process.env.PADDLE_PRICE_ID_PRO = 'pri_sandbox';
    const live = loadPaddleLiveValidationCredentials();
    expect(live.apiKey).toBeNull();
    expect(live.priceIds.pro).toBeUndefined();
  });

  it('loads live validation credentials only from PADDLE_LIVE_*', () => {
    snapshotEnv();
    process.env.PADDLE_LIVE_API_KEY = 'live_only_key';
    process.env.PADDLE_LIVE_PRICE_ID_PRO = 'pri_live_only';
    const live = loadPaddleLiveValidationCredentials();
    expect(live.apiKey).toBe('live_only_key');
    expect(live.priceIds.pro).toBe('pri_live_only');
  });
});
