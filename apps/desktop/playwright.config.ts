import path from 'node:path';

import { config as loadDotenv } from 'dotenv';
import { defineConfig } from '@playwright/test';

import { resolveE2eDatabaseUrl } from './e2e/helpers/e2e-env.js';

loadDotenv({ path: path.resolve(process.cwd(), '../../.env') });

const desktopRoot = process.cwd();
const apiPort = Number(process.env.API_E2E_PORT ?? 3031);
const apiOrigin = `http://localhost:${apiPort}`;
const authOrigin = 'http://localhost:5173';
const databaseUrl = resolveE2eDatabaseUrl();

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/ensure-test-db.mjs',
  timeout: 180_000,
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: 'list',
  outputDir: 'test-results/e2e',
  // Electron tests manage their own process; only the API is started here.
  webServer: {
    command: 'pnpm --filter @project/api exec tsx src/server.ts',
    url: `${apiOrigin}/health/live`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    env: {
      ...process.env,
      NODE_ENV: 'development',
      DATABASE_URL: databaseUrl,
      API_HOST: '127.0.0.1',
      API_PORT: String(apiPort),
      BETTER_AUTH_URL: apiOrigin,
      AUTH_TRUSTED_ORIGINS: `${authOrigin},http://localhost:5173`,
      API_CORS_ORIGINS: `${authOrigin},http://localhost:5173`,
      AUTH_REQUIRE_EMAIL_VERIFICATION: 'false',
      AUTH_EMAIL_DELIVERY_ENABLED: 'false',
      AUTH_RATE_LIMIT_ENABLED: 'false',
      EMAIL_TRANSPORT: 'unavailable',
      OBSERVABILITY_ERROR_REPORT_ENABLED: 'false',
      E2E_FAKE_ASSISTANCE: '1',
    },
  },
  metadata: {
    desktopRoot,
    apiOrigin,
    authOrigin,
  },
});
