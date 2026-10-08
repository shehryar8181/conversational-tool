import { describe, expect, it } from 'vitest';

import './../helpers/load-test-env.js';

import { loadApiConfig } from '../../src/config/api-config.js';

describe('loadApiConfig', () => {
  it('fails clearly when DATABASE_URL is missing', () => {
    const previous = process.env.DATABASE_URL;
    delete process.env.DATABASE_URL;
    try {
      expect(() => loadApiConfig()).toThrow(/DATABASE_URL is missing/);
    } finally {
      if (previous === undefined) {
        delete process.env.DATABASE_URL;
      } else {
        process.env.DATABASE_URL = previous;
      }
    }
  });

  it('fails clearly when REDIS_URL is missing', () => {
    const previous = process.env.REDIS_URL;
    delete process.env.REDIS_URL;
    try {
      expect(() => loadApiConfig()).toThrow(/REDIS_URL is missing/);
    } finally {
      if (previous === undefined) {
        delete process.env.REDIS_URL;
      } else {
        process.env.REDIS_URL = previous;
      }
    }
  });

  it('loads HTTP settings without exposing credentials', () => {
    const config = loadApiConfig();
    expect(config.port).toBeGreaterThan(0);
    expect(config.corsOrigins.length).toBeGreaterThan(0);
    expect(JSON.stringify(config.corsOrigins)).not.toMatch(/password|secret/i);
  });
});
