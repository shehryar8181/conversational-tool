import { z } from 'zod';

import { getOptionalEnv } from './runtime-config.js';

const logLevelSchema = z.enum(['debug', 'info', 'warn', 'error']);

export interface ObservabilityConfig {
  /** Minimum structured log level for @project/telemetry console logger. */
  readonly logLevel: z.infer<typeof logLevelSchema>;
  /**
   * When true and errorReportUrl is set, unexpected errors may be POSTed
   * to the configured endpoint. Default false — local capture only.
   */
  readonly errorReportEnabled: boolean;
  /** Optional HTTPS webhook for sanitized error events. Never a browser-visible value. */
  readonly errorReportUrl: string | null;
  readonly errorReportTimeoutMs: number;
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
  throw new Error('OBSERVABILITY_ERROR_REPORT_ENABLED is invalid.');
}

function parsePositiveInt(value: string | undefined, fallback: number): number {
  if (value === undefined) {
    return fallback;
  }
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error('OBSERVABILITY_ERROR_REPORT_TIMEOUT_MS is invalid.');
  }
  return parsed;
}

/**
 * Load observability configuration (M51).
 * Remote error reporting stays disabled unless explicitly enabled with a URL.
 */
export function loadObservabilityConfig(): ObservabilityConfig {
  const logLevel = logLevelSchema.parse(getOptionalEnv('OBSERVABILITY_LOG_LEVEL') ?? 'info');
  const errorReportEnabled = parseBoolean(
    getOptionalEnv('OBSERVABILITY_ERROR_REPORT_ENABLED'),
    false,
  );
  const rawUrl = getOptionalEnv('OBSERVABILITY_ERROR_REPORT_URL') ?? null;
  let errorReportUrl: string | null = null;
  if (rawUrl) {
    const parsed = z.string().url().parse(rawUrl);
    if (!parsed.startsWith('https://') && !parsed.startsWith('http://127.0.0.1') && !parsed.startsWith('http://localhost')) {
      throw new Error(
        'OBSERVABILITY_ERROR_REPORT_URL must use https:// (or localhost/127.0.0.1 for local tests).',
      );
    }
    errorReportUrl = parsed;
  }

  return {
    logLevel,
    errorReportEnabled: errorReportEnabled && Boolean(errorReportUrl),
    errorReportUrl,
    errorReportTimeoutMs: parsePositiveInt(
      getOptionalEnv('OBSERVABILITY_ERROR_REPORT_TIMEOUT_MS'),
      2_000,
    ),
  };
}
