import { z } from 'zod';

import { getOptionalEnv } from './runtime-config.js';

const originSchema = z.string().url();

export interface AuthConfig {
  secret: string;
  baseUrl: string;
  trustedOrigins: string[];
  sessionLifetimeSeconds: number;
  sessionUpdateAgeSeconds: number;
  requireEmailVerification: boolean;
  emailDeliveryEnabled: boolean;
  rateLimitEnabled: boolean;
  minPasswordLength: number;
  maxPasswordLength: number;
  /** Rate-limit window (seconds) for sensitive auth endpoints in tests/dev overrides. */
  rateLimitSignInWindowSeconds: number;
  rateLimitSignInMax: number;
  rateLimitSignUpWindowSeconds: number;
  rateLimitSignUpMax: number;
  rateLimitPasswordResetWindowSeconds: number;
  rateLimitPasswordResetMax: number;
}

function parseBoolean(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined) {
    return fallback;
  }
  const normalized = value.trim().toLowerCase();
  if (normalized === 'true' || normalized === '1') {
    return true;
  }
  if (normalized === 'false' || normalized === '0') {
    return false;
  }
  throw new Error('Invalid boolean configuration value.');
}

function parsePositiveInt(value: string | undefined, fallback: number, name: string): number {
  if (value === undefined) {
    return fallback;
  }
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(`${name} is invalid.`);
  }
  return parsed;
}

function parseTrustedOrigins(
  raw: string | undefined,
  corsFallback: string[] | undefined,
): string[] {
  const source =
    raw !== undefined && raw.trim() !== ''
      ? raw
      : (corsFallback?.join(',') ?? 'http://localhost:3000,http://localhost:3002');

  const origins = source
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0);

  if (origins.length === 0) {
    throw new Error('AUTH_TRUSTED_ORIGINS must include at least one origin.');
  }

  for (const origin of origins) {
    if (origin === '*') {
      throw new Error('AUTH_TRUSTED_ORIGINS must not use a wildcard origin.');
    }
    const parsed = originSchema.safeParse(origin);
    if (!parsed.success) {
      throw new Error('AUTH_TRUSTED_ORIGINS contains an invalid origin.');
    }
  }

  return origins;
}

function assertSecretStrength(
  secret: string,
  environment: 'development' | 'test' | 'production',
): void {
  if (secret.length < 32) {
    throw new Error('BETTER_AUTH_SECRET must be at least 32 characters.');
  }
  if (environment === 'production') {
    if (
      secret.includes('replace-with') ||
      secret.includes('change_me') ||
      secret.includes('local_dev_only') ||
      secret === 'replace-with-long-random-secret'
    ) {
      throw new Error('BETTER_AUTH_SECRET must not use a development placeholder in production.');
    }
  }
}

/**
 * Load server-only Better Auth configuration.
 * Never logs or returns secret values in error messages beyond presence checks.
 */
export function loadAuthConfig(options?: {
  environment?: 'development' | 'test' | 'production';
  corsOrigins?: string[];
}): AuthConfig {
  const environment = options?.environment ?? 'development';

  const secret = getOptionalEnv('BETTER_AUTH_SECRET');
  if (!secret) {
    throw new Error('BETTER_AUTH_SECRET is required.');
  }
  assertSecretStrength(secret, environment);

  const baseUrl = getOptionalEnv('BETTER_AUTH_URL') ?? 'http://127.0.0.1:3001';
  const baseUrlParsed = originSchema.safeParse(baseUrl);
  if (!baseUrlParsed.success) {
    throw new Error('BETTER_AUTH_URL is invalid.');
  }

  const sessionLifetimeSeconds = parsePositiveInt(
    getOptionalEnv('AUTH_SESSION_LIFETIME_SECONDS'),
    60 * 60 * 24 * 7,
    'AUTH_SESSION_LIFETIME_SECONDS',
  );
  const sessionUpdateAgeSeconds = parsePositiveInt(
    getOptionalEnv('AUTH_SESSION_UPDATE_AGE_SECONDS'),
    60 * 60 * 24,
    'AUTH_SESSION_UPDATE_AGE_SECONDS',
  );

  if (sessionUpdateAgeSeconds >= sessionLifetimeSeconds) {
    throw new Error(
      'AUTH_SESSION_UPDATE_AGE_SECONDS must be less than AUTH_SESSION_LIFETIME_SECONDS.',
    );
  }

  const requireEmailVerificationDefault = environment === 'production';
  const requireEmailVerification = parseBoolean(
    getOptionalEnv('AUTH_REQUIRE_EMAIL_VERIFICATION'),
    requireEmailVerificationDefault,
  );

  const emailDeliveryDefault = environment === 'production';
  const emailDeliveryEnabled = parseBoolean(
    getOptionalEnv('AUTH_EMAIL_DELIVERY_ENABLED'),
    emailDeliveryDefault,
  );

  const rateLimitEnabled = parseBoolean(getOptionalEnv('AUTH_RATE_LIMIT_ENABLED'), true);

  if (environment === 'production') {
    if (!requireEmailVerification) {
      throw new Error(
        'AUTH_REQUIRE_EMAIL_VERIFICATION must be enabled in production. Real email delivery is required before production onboarding.',
      );
    }
    if (!emailDeliveryEnabled) {
      throw new Error(
        'AUTH_EMAIL_DELIVERY_ENABLED must be enabled in production. Integrate a transactional email provider before production onboarding.',
      );
    }
    if (!rateLimitEnabled) {
      throw new Error('AUTH_RATE_LIMIT_ENABLED must remain enabled in production.');
    }
  }

  return {
    secret,
    baseUrl,
    trustedOrigins: parseTrustedOrigins(
      getOptionalEnv('AUTH_TRUSTED_ORIGINS'),
      options?.corsOrigins,
    ),
    sessionLifetimeSeconds,
    sessionUpdateAgeSeconds,
    requireEmailVerification,
    emailDeliveryEnabled,
    rateLimitEnabled,
    minPasswordLength: 12,
    maxPasswordLength: 128,
    rateLimitSignInWindowSeconds: parsePositiveInt(
      getOptionalEnv('AUTH_RATE_LIMIT_SIGN_IN_WINDOW_SECONDS'),
      10,
      'AUTH_RATE_LIMIT_SIGN_IN_WINDOW_SECONDS',
    ),
    rateLimitSignInMax: parsePositiveInt(
      getOptionalEnv('AUTH_RATE_LIMIT_SIGN_IN_MAX'),
      5,
      'AUTH_RATE_LIMIT_SIGN_IN_MAX',
    ),
    rateLimitSignUpWindowSeconds: parsePositiveInt(
      getOptionalEnv('AUTH_RATE_LIMIT_SIGN_UP_WINDOW_SECONDS'),
      60,
      'AUTH_RATE_LIMIT_SIGN_UP_WINDOW_SECONDS',
    ),
    rateLimitSignUpMax: parsePositiveInt(
      getOptionalEnv('AUTH_RATE_LIMIT_SIGN_UP_MAX'),
      5,
      'AUTH_RATE_LIMIT_SIGN_UP_MAX',
    ),
    rateLimitPasswordResetWindowSeconds: parsePositiveInt(
      getOptionalEnv('AUTH_RATE_LIMIT_PASSWORD_RESET_WINDOW_SECONDS'),
      60,
      'AUTH_RATE_LIMIT_PASSWORD_RESET_WINDOW_SECONDS',
    ),
    rateLimitPasswordResetMax: parsePositiveInt(
      getOptionalEnv('AUTH_RATE_LIMIT_PASSWORD_RESET_MAX'),
      3,
      'AUTH_RATE_LIMIT_PASSWORD_RESET_MAX',
    ),
  };
}
