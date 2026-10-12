import { afterEach, describe, expect, it } from 'vitest';

import { loadObservabilityConfig } from './observability-config.js';

const KEYS = [
  'OBSERVABILITY_LOG_LEVEL',
  'OBSERVABILITY_ERROR_REPORT_ENABLED',
  'OBSERVABILITY_ERROR_REPORT_URL',
  'OBSERVABILITY_ERROR_REPORT_TIMEOUT_MS',
] as const;

describe('loadObservabilityConfig', () => {
  afterEach(() => {
    for (const key of KEYS) {
      delete process.env[key];
    }
  });

  it('defaults to local-only reporting', () => {
    const config = loadObservabilityConfig();
    expect(config.errorReportEnabled).toBe(false);
    expect(config.errorReportUrl).toBeNull();
    expect(config.logLevel).toBe('info');
  });

  it('does not enable remote reporting without a URL', () => {
    process.env.OBSERVABILITY_ERROR_REPORT_ENABLED = 'true';
    const config = loadObservabilityConfig();
    expect(config.errorReportEnabled).toBe(false);
  });

  it('enables remote reporting when URL and flag are set', () => {
    process.env.OBSERVABILITY_ERROR_REPORT_ENABLED = 'true';
    process.env.OBSERVABILITY_ERROR_REPORT_URL = 'https://example.com/errors';
    const config = loadObservabilityConfig();
    expect(config.errorReportEnabled).toBe(true);
    expect(config.errorReportUrl).toBe('https://example.com/errors');
  });
});
