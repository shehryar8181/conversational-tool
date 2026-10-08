import './load-test-env.js';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createDatabase, type DatabaseHandle } from '@project/db';

import { buildApp } from './app.js';
import { loadApiConfig } from './config/api-config.js';

describe('API /health', () => {
  let database: DatabaseHandle;
  let app: Awaited<ReturnType<typeof buildApp>>;
  let config: ReturnType<typeof loadApiConfig>;

  beforeAll(async () => {
    config = loadApiConfig();
    database = createDatabase(config.database);
    app = await buildApp({ config, database });
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
    if (database) {
      await database.close();
    }
  });

  it('returns 200 with database dependency ok when PostgreSQL is available', async () => {
    const response = await app.inject({ method: 'GET', url: '/health' });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      status: 'ok',
      service: 'api',
      environment: config.environment,
      dependencies: {
        database: 'ok',
      },
    });
  });
});

describe('API configuration', () => {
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

  it('fails clearly when DATABASE_URL is malformed without echoing credentials', () => {
    const previous = process.env.DATABASE_URL;
    process.env.DATABASE_URL = 'not-a-url';

    try {
      expect(() => loadApiConfig()).toThrow(/DATABASE_URL is malformed/);
      try {
        loadApiConfig();
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        expect(message).not.toMatch(/password|local_dev|saas_dev/i);
      }
    } finally {
      if (previous === undefined) {
        delete process.env.DATABASE_URL;
      } else {
        process.env.DATABASE_URL = previous;
      }
    }
  });
});
