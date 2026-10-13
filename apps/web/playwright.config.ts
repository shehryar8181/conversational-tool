import path from 'node:path';

import { config as loadDotenv } from 'dotenv';
import { defineConfig, devices } from '@playwright/test';

import { resolveE2eDatabaseUrl } from './e2e/helpers/e2e-env.js';

// Playwright loads this config as CJS; avoid import.meta. cwd is apps/web.
loadDotenv({ path: path.resolve(process.cwd(), '../../.env') });

const webPort = Number(process.env.WEB_E2E_PORT ?? 3010);
const apiPort = Number(process.env.API_E2E_PORT ?? 3011);
const apiOrigin = `http://localhost:${apiPort}`;
const webOrigin = `http://localhost:${webPort}`;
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
    baseURL: webOrigin,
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
        AUTH_TRUSTED_ORIGINS: webOrigin,
        API_CORS_ORIGINS: webOrigin,
        AUTH_REQUIRE_EMAIL_VERIFICATION: 'false',
        AUTH_EMAIL_DELIVERY_ENABLED: 'false',
        AUTH_RATE_LIMIT_ENABLED: 'false',
        EMAIL_TRANSPORT: 'unavailable',
        OBSERVABILITY_ERROR_REPORT_ENABLED: 'false',
      },
    },
    {
      command: `pnpm --filter @project/web exec next dev --port ${webPort}`,
      url: webOrigin,
      reuseExistingServer: false,
      timeout: 180_000,
      env: {
        ...process.env,
        NEXT_PUBLIC_API_URL: apiOrigin,
      },
    },
  ],
});
