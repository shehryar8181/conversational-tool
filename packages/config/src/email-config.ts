import { z } from 'zod';

import { getOptionalEnv } from './runtime-config.js';

const originSchema = z.string().url();

export type EmailTransportKind = 'unavailable' | 'smtp' | 'memory';

export interface EmailConfig {
  transport: EmailTransportKind;
  /** Required when transport is smtp. */
  fromAddress: string | null;
  smtp: {
    host: string | null;
    port: number;
    secure: boolean;
    user: string | null;
    password: string | null;
    /** Optional full SMTP URL; takes precedence over host fields when set. */
    url: string | null;
  };
  /**
   * Origins allowed in transactional action links (verification / reset).
   * Derived from EMAIL_ALLOWED_LINK_ORIGINS or AUTH_TRUSTED_ORIGINS + BETTER_AUTH_URL.
   */
  allowedLinkOrigins: string[];
  /** Max delivery attempts including the initial try. */
  maxAttempts: number;
  /** Base backoff between queue retries (ms). */
  retryBackoffMs: number;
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

function parseOrigins(raw: string | undefined): string[] {
  if (!raw?.trim()) {
    return [];
  }
  return raw
    .split(',')
    .map((part) => part.trim().replace(/\/+$/, ''))
    .filter(Boolean)
    .map((origin) => originSchema.parse(origin));
}

function originFromUrl(raw: string | undefined): string | null {
  if (!raw?.trim()) {
    return null;
  }
  const parsed = new URL(raw.trim());
  return `${parsed.protocol}//${parsed.host}`;
}

/**
 * Load email/notification transport configuration (M47).
 * Missing SMTP credentials yield transport `unavailable` — never a silent fake success.
 */
export function loadEmailConfig(options?: {
  readonly environment?: 'development' | 'test' | 'production';
}): EmailConfig {
  const environment = options?.environment ?? 'development';
  const transportRaw = (getOptionalEnv('EMAIL_TRANSPORT') ?? 'unavailable').trim().toLowerCase();
  if (transportRaw !== 'unavailable' && transportRaw !== 'smtp' && transportRaw !== 'memory') {
    throw new Error('EMAIL_TRANSPORT must be unavailable, smtp, or memory.');
  }
  let transport = transportRaw as EmailTransportKind;

  if (environment === 'production' && transport === 'memory') {
    throw new Error('EMAIL_TRANSPORT=memory is not allowed in production.');
  }

  const fromAddress = getOptionalEnv('EMAIL_FROM')?.trim() || null;
  const smtpUrl = getOptionalEnv('EMAIL_SMTP_URL')?.trim() || null;
  const smtpHost = getOptionalEnv('EMAIL_SMTP_HOST')?.trim() || null;
  const smtpUser = getOptionalEnv('EMAIL_SMTP_USER')?.trim() || null;
  const smtpPassword = getOptionalEnv('EMAIL_SMTP_PASSWORD')?.trim() || null;
  const smtpPort = parsePositiveInt(getOptionalEnv('EMAIL_SMTP_PORT'), 587, 'EMAIL_SMTP_PORT');
  const smtpSecure = parseBoolean(getOptionalEnv('EMAIL_SMTP_SECURE'), smtpPort === 465);

  if (transport === 'smtp') {
    if (!fromAddress) {
      throw new Error('EMAIL_FROM is required when EMAIL_TRANSPORT=smtp.');
    }
    if (!smtpUrl && !smtpHost) {
      throw new Error('EMAIL_SMTP_URL or EMAIL_SMTP_HOST is required when EMAIL_TRANSPORT=smtp.');
    }
  }

  // Explicit unavailable stays unavailable even if SMTP vars are present.
  if (transport === 'smtp' && !smtpUrl && !smtpHost) {
    transport = 'unavailable';
  }

  const explicitOrigins = parseOrigins(getOptionalEnv('EMAIL_ALLOWED_LINK_ORIGINS'));
  const trusted = parseOrigins(getOptionalEnv('AUTH_TRUSTED_ORIGINS'));
  const authBase = originFromUrl(getOptionalEnv('BETTER_AUTH_URL'));
  const siteOrigin = originFromUrl(getOptionalEnv('NEXT_PUBLIC_SITE_URL'));
  const webOrigin = originFromUrl(getOptionalEnv('DESKTOP_WEB_URL'));

  const allowedLinkOrigins = Array.from(
    new Set(
      [...explicitOrigins, ...trusted, authBase, siteOrigin, webOrigin].filter(
        (value): value is string => Boolean(value),
      ),
    ),
  );

  if (allowedLinkOrigins.length === 0) {
    // Safe local default when nothing is configured yet.
    allowedLinkOrigins.push('http://localhost:3000', 'http://localhost:3001');
  }

  return {
    transport,
    fromAddress,
    smtp: {
      host: smtpHost,
      port: smtpPort,
      secure: smtpSecure,
      user: smtpUser,
      password: smtpPassword,
      url: smtpUrl,
    },
    allowedLinkOrigins,
    maxAttempts: parsePositiveInt(getOptionalEnv('EMAIL_MAX_ATTEMPTS'), 5, 'EMAIL_MAX_ATTEMPTS'),
    retryBackoffMs: parsePositiveInt(
      getOptionalEnv('EMAIL_RETRY_BACKOFF_MS'),
      2_000,
      'EMAIL_RETRY_BACKOFF_MS',
    ),
  };
}
