import { z } from 'zod';

import { getOptionalEnv } from './runtime-config.js';

const logLevelSchema = z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']);

export type ApiLogLevel = z.infer<typeof logLevelSchema>;

export interface ApiHttpConfig {
  host: string;
  port: number;
  corsOrigins: string[];
  bodyLimitBytes: number;
  logLevel: ApiLogLevel;
  docsEnabled: boolean;
}

function parsePositiveInt(value: string | undefined, fallback: number): number {
  if (value === undefined) {
    return fallback;
  }
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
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
  return fallback;
}

/**
 * Parse a comma-separated CORS origin allowlist.
 * Rejects wildcard origins (never combine `*` with credentialed CORS).
 */
export function parseCorsOrigins(raw: string | undefined): string[] {
  if (raw === undefined || raw.trim() === '') {
    return ['http://localhost:3000', 'http://localhost:3002'];
  }

  const origins = raw
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0);

  for (const origin of origins) {
    if (origin === '*') {
      throw new Error('API_CORS_ORIGINS must not use a wildcard origin.');
    }
    try {
      const parsed = new URL(origin);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        throw new Error('API_CORS_ORIGINS contains an invalid origin.');
      }
    } catch (error) {
      if (error instanceof Error && error.message.startsWith('API_CORS_ORIGINS')) {
        throw error;
      }
      throw new Error('API_CORS_ORIGINS contains an invalid origin.');
    }
  }

  return origins;
}

export function loadApiHttpConfig(options?: {
  environment?: 'development' | 'test' | 'production';
}): ApiHttpConfig {
  const environment = options?.environment ?? 'development';

  const portRaw = getOptionalEnv('API_PORT') ?? getOptionalEnv('PORT') ?? '3001';
  const port = parsePositiveInt(portRaw, 3001);
  if (port < 1 || port > 65_535) {
    throw new Error('API_PORT is invalid.');
  }

  const bodyLimitBytes = parsePositiveInt(getOptionalEnv('API_BODY_LIMIT_BYTES'), 1_048_576);
  if (bodyLimitBytes < 1024 || bodyLimitBytes > 20 * 1024 * 1024) {
    throw new Error('API_BODY_LIMIT_BYTES is invalid.');
  }

  const logLevelRaw = getOptionalEnv('API_LOG_LEVEL') ?? 'info';
  const logLevelParsed = logLevelSchema.safeParse(logLevelRaw);
  if (!logLevelParsed.success) {
    throw new Error('API_LOG_LEVEL is invalid.');
  }

  const docsDefault = environment !== 'production';
  const docsEnabled = parseBoolean(getOptionalEnv('API_DOCS_ENABLED'), docsDefault);

  // Containers must listen on all interfaces; loopback-only binds break Docker networking.
  const defaultHost = environment === 'production' ? '0.0.0.0' : '127.0.0.1';

  return {
    host: getOptionalEnv('API_HOST') ?? defaultHost,
    port,
    corsOrigins: parseCorsOrigins(getOptionalEnv('API_CORS_ORIGINS')),
    bodyLimitBytes,
    logLevel: logLevelParsed.data,
    docsEnabled,
  };
}
