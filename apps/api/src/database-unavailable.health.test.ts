import './load-test-env.js';

import { afterAll, describe, expect, it } from 'vitest';

import { createDatabase, type DatabaseHandle } from '@project/db';

import { buildApp } from './app.js';
import { loadApiConfig } from './config/api-config.js';

describe('API /health with unavailable database', () => {
  let database: DatabaseHandle;
  let app: Awaited<ReturnType<typeof buildApp>>;

  afterAll(async () => {
    if (app) {
      await app.close();
    }
    if (database) {
      await database.close();
    }
  });

  it('returns 503 and does not claim database ok', async () => {
    const config = loadApiConfig();
    database = createDatabase({
      ...config.database,
      databaseUrl: 'postgresql://saas_dev:local_dev_only_change_me@127.0.0.1:1/conversational_tool',
      connectionTimeoutMs: 500,
    });
    app = await buildApp({ config, database });

    const response = await app.inject({ method: 'GET', url: '/health' });
    const body = response.json() as {
      status: string;
      dependencies: { database: string };
    };

    expect(response.statusCode).toBe(503);
    expect(body.status).toBe('error');
    expect(body.dependencies.database).toBe('unavailable');
    expect(JSON.stringify(body)).not.toMatch(/password|DATABASE_URL/i);
  });
});
