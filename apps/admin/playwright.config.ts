import path from 'node:path';

import { config as loadDotenv } from 'dotenv';
import { defineConfig, devices } from '@playwright/test';

import { resolveE2eDatabaseUrl } from './e2e/helpers/e2e-env.js';

loadDotenv({ path: path.resolve(process.cwd(), '../../.env') });

const adminPort = Number(process.env.ADMIN_E2E_PORT ?? 3020);
const apiPort = Number(process.env.API_E2E_PORT ?? 3021);
const apiOrigin = `http://localhost:${apiPort}`;
const adminOrigin = `http://localhost:${adminPort}`;
const databaseUrl = resolveE2eDatabaseUrl();

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/ensure-test-db.mjs',
  timeout: 120_000,
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  outputDir: 'test-results/e2e',
  use: {
    baseURL: adminOrigin,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: [
    {
      command: 'pnpm --filter @project/api exec tsx src/server.ts',
      url: `${apiOrigin}/health/live`,
      reuseExistingServer: false,
      timeout: 180_000,
      env: {
        ...process.env,
        NODE_ENV: 'development',
        DATABASE_URL: databaseUrl,
        API_HOST: '127.0.0.1',
        API_PORT: String(apiPort),
        BETTER_AUTH_URL: apiOrigin,
        AUTH_TRUSTED_ORIGINS: `${adminOrigin},http://127.0.0.1:3010`,
        API_CORS_ORIGINS: `${adminOrigin},http://127.0.0.1:3010`,
        AUTH_REQUIRE_EMAIL_VERIFICATION: 'false',
        AUTH_EMAIL_DELIVERY_ENABLED: 'false',
        AUTH_RATE_LIMIT_ENABLED: 'false',
        EMAIL_TRANSPORT: 'unavailable',
        OBSERVABILITY_ERROR_REPORT_ENABLED: 'false',
      },
    },
    {
      command: `pnpm --filter @project/admin exec next dev --port ${adminPort}`,
      url: adminOrigin,
      reuseExistingServer: false,
      timeout: 180_000,
      env: {
        ...process.env,
        NEXT_PUBLIC_API_URL: apiOrigin,
      },
    },
  ],
});
