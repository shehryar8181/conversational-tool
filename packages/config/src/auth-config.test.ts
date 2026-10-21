import { afterEach, describe, expect, it } from 'vitest';

import { loadAuthConfig } from './auth-config.js';

const ORIGINAL_ENV = { ...process.env };

afterEach(() => {
  process.env = { ...ORIGINAL_ENV };
});

function setBaseAuthEnv(overrides: Record<string, string | undefined> = {}): void {
  process.env.BETTER_AUTH_SECRET = 'test-secret-with-sufficient-entropy-32chars!!';
  process.env.BETTER_AUTH_URL = 'http://127.0.0.1:3001';
  process.env.AUTH_TRUSTED_ORIGINS = 'http://localhost:3000,http://localhost:3002';
  process.env.AUTH_REQUIRE_EMAIL_VERIFICATION = 'false';
  process.env.AUTH_EMAIL_DELIVERY_ENABLED = 'false';
  process.env.AUTH_RATE_LIMIT_ENABLED = 'true';
  for (const [key, value] of Object.entries(overrides)) {
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
}

describe('loadAuthConfig', () => {
  it('loads development defaults', () => {
    setBaseAuthEnv();
    const config = loadAuthConfig({ environment: 'development' });
    expect(config.sessionLifetimeSeconds).toBe(60 * 60 * 24 * 7);
    expect(config.sessionUpdateAgeSeconds).toBe(60 * 60 * 24);
    expect(config.requireEmailVerification).toBe(false);
    expect(config.emailDeliveryEnabled).toBe(false);
    expect(config.minPasswordLength).toBe(12);
  });

  it('fails when secret is missing without revealing values', () => {
    setBaseAuthEnv({ BETTER_AUTH_SECRET: undefined });
    expect(() => loadAuthConfig({ environment: 'development' })).toThrow(
      /BETTER_AUTH_SECRET is required/,
    );
  });

  it('rejects production without email verification', () => {
    setBaseAuthEnv({
      AUTH_REQUIRE_EMAIL_VERIFICATION: 'false',
      AUTH_EMAIL_DELIVERY_ENABLED: 'true',
    });
    expect(() => loadAuthConfig({ environment: 'production' })).toThrow(
      /AUTH_REQUIRE_EMAIL_VERIFICATION/,
    );
  });

  it('rejects production without email delivery', () => {
    setBaseAuthEnv({
      AUTH_REQUIRE_EMAIL_VERIFICATION: 'true',
      AUTH_EMAIL_DELIVERY_ENABLED: 'false',
    });
    expect(() => loadAuthConfig({ environment: 'production' })).toThrow(
      /AUTH_EMAIL_DELIVERY_ENABLED/,
    );
  });

  it('rejects wildcard trusted origins', () => {
    setBaseAuthEnv({ AUTH_TRUSTED_ORIGINS: '*' });
    expect(() => loadAuthConfig({ environment: 'development' })).toThrow(/wildcard/);
  });

  it('defaults AUTH_RATE_LIMIT_ENABLED to true when unset', () => {
    setBaseAuthEnv({ AUTH_RATE_LIMIT_ENABLED: undefined });
    const config = loadAuthConfig({ environment: 'development' });
    expect(config.rateLimitEnabled).toBe(true);
  });

  it('allows disabling rate limits outside production', () => {
    setBaseAuthEnv({ AUTH_RATE_LIMIT_ENABLED: 'false' });
    const config = loadAuthConfig({ environment: 'development' });
    expect(config.rateLimitEnabled).toBe(false);
  });

  it('rejects production when AUTH_RATE_LIMIT_ENABLED is false', () => {
    setBaseAuthEnv({
      AUTH_REQUIRE_EMAIL_VERIFICATION: 'true',
      AUTH_EMAIL_DELIVERY_ENABLED: 'true',
      AUTH_RATE_LIMIT_ENABLED: 'false',
    });
    expect(() => loadAuthConfig({ environment: 'production' })).toThrow(
      /AUTH_RATE_LIMIT_ENABLED must remain enabled in production/,
    );
  });

  it('rejects invalid AUTH_RATE_LIMIT_ENABLED values', () => {
    setBaseAuthEnv({ AUTH_RATE_LIMIT_ENABLED: 'maybe' });
    expect(() => loadAuthConfig({ environment: 'development' })).toThrow(
      /Invalid boolean configuration value/,
    );
  });
});
