import { afterEach, describe, expect, it } from 'vitest';

import { loadPaddleBillingConfig, resolveConfiguredPriceId } from './paddle-billing-config.js';

const KEYS = [
  'PADDLE_API_KEY',
  'PADDLE_ENVIRONMENT',
  'PADDLE_WEBHOOK_SECRET',
  'PADDLE_CLIENT_TOKEN',
  'PADDLE_PRICE_ID_PRO',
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

  it('rejects non-sandbox environment without enabling live mode', () => {
    snapshotEnv();
    process.env.PADDLE_ENVIRONMENT = 'production';
    process.env.PADDLE_API_KEY = 'test_key';
    process.env.PADDLE_WEBHOOK_SECRET = 'whsec_test';
    process.env.PADDLE_CLIENT_TOKEN = 'test_client';
    process.env.PADDLE_PRICE_ID_PRO = 'pri_test';
    const config = loadPaddleBillingConfig();
    expect(config.checkoutEnabled).toBe(false);
    expect(config.apiKey).toBeNull();
    expect(config.unavailableReason).toMatch(/sandbox/i);
  });

  it('enables checkout only when sandbox secrets and catalog are complete', () => {
    snapshotEnv();
    process.env.PADDLE_ENVIRONMENT = 'sandbox';
    process.env.PADDLE_API_KEY = 'test_api_key';
    process.env.PADDLE_WEBHOOK_SECRET = 'test_webhook_secret';
    process.env.PADDLE_CLIENT_TOKEN = 'test_client_token';
    process.env.PADDLE_PRICE_ID_PRO = 'pri_01sandbox';
    const config = loadPaddleBillingConfig();
    expect(config.checkoutEnabled).toBe(true);
    expect(config.priceIds.pro).toBe('pri_01sandbox');
    expect(resolveConfiguredPriceId(config, 'pro')).toBe('pri_01sandbox');
    expect(resolveConfiguredPriceId(config, 'enterprise')).toBeNull();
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
});
