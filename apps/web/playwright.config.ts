import { defineConfig, devices } from '@playwright/test';

const webPort = Number(process.env.WEB_E2E_PORT ?? 3010);
const apiPort = Number(process.env.API_E2E_PORT ?? 3011);
const apiOrigin = `http://localhost:${apiPort}`;

export default defineConfig({
  testDir: './e2e',
  timeout: 120_000,
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${webPort}`,
    trace: 'on-first-retry',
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
      timeout: 120_000,
      env: {
        ...process.env,
        API_HOST: '127.0.0.1',
        API_PORT: String(apiPort),
        BETTER_AUTH_URL: apiOrigin,
        AUTH_TRUSTED_ORIGINS: `http://localhost:${webPort}`,
        API_CORS_ORIGINS: `http://localhost:${webPort}`,
        AUTH_REQUIRE_EMAIL_VERIFICATION: 'false',
        AUTH_EMAIL_DELIVERY_ENABLED: 'false',
        AUTH_RATE_LIMIT_ENABLED: 'false',
      },
    },
    {
      command: `pnpm --filter @project/web exec next dev --port ${webPort}`,
      url: `http://localhost:${webPort}`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        ...process.env,
        NEXT_PUBLIC_API_URL: apiOrigin,
      },
    },
  ],
});
