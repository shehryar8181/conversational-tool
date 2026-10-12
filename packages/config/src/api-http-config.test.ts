import { describe, expect, it } from 'vitest';

import { loadApiHttpConfig, parseCorsOrigins } from './api-http-config.js';

describe('parseCorsOrigins', () => {
  it('parses a comma-separated allowlist', () => {
    expect(parseCorsOrigins('http://localhost:3000, http://localhost:3002')).toEqual([
      'http://localhost:3000',
      'http://localhost:3002',
    ]);
  });

  it('rejects wildcard origins', () => {
    expect(() => parseCorsOrigins('*')).toThrow(/wildcard/);
  });

  it('rejects malformed origins without echoing secrets', () => {
    expect(() => parseCorsOrigins('not-a-url')).toThrow(/invalid origin/);
  });
});

describe('loadApiHttpConfig', () => {
  it('loads defaults for development', () => {
    const previous = {
      API_PORT: process.env.API_PORT,
      PORT: process.env.PORT,
      API_CORS_ORIGINS: process.env.API_CORS_ORIGINS,
      API_DOCS_ENABLED: process.env.API_DOCS_ENABLED,
    };

    delete process.env.API_PORT;
    delete process.env.PORT;
    delete process.env.API_CORS_ORIGINS;
    delete process.env.API_DOCS_ENABLED;

    try {
      const config = loadApiHttpConfig({ environment: 'development' });
      expect(config.port).toBe(3001);
      expect(config.host).toBe('127.0.0.1');
      expect(config.docsEnabled).toBe(true);
      expect(config.corsOrigins.length).toBeGreaterThan(0);
    } finally {
      for (const [key, value] of Object.entries(previous)) {
        if (value === undefined) {
          delete process.env[key];
        } else {
          process.env[key] = value;
        }
      }
    }
  });

  it('disables docs by default in production', () => {
    const previous = process.env.API_DOCS_ENABLED;
    delete process.env.API_DOCS_ENABLED;
    try {
      const config = loadApiHttpConfig({ environment: 'production' });
      expect(config.docsEnabled).toBe(false);
    } finally {
      if (previous === undefined) {
        delete process.env.API_DOCS_ENABLED;
      } else {
        process.env.API_DOCS_ENABLED = previous;
      }
    }
  });

  it('defaults API_HOST to 0.0.0.0 in production for containers', () => {
    const previous = process.env.API_HOST;
    delete process.env.API_HOST;
    try {
      expect(loadApiHttpConfig({ environment: 'production' }).host).toBe('0.0.0.0');
      expect(loadApiHttpConfig({ environment: 'development' }).host).toBe('127.0.0.1');
    } finally {
      if (previous === undefined) {
        delete process.env.API_HOST;
      } else {
        process.env.API_HOST = previous;
      }
    }
  });
});
