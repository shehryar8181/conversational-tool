import { config as loadDotenv } from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
loadDotenv({ path: path.join(repoRoot, '.env') });

// Ensure auth config can load in CI/local even if .env omits the secret.
if (!process.env.BETTER_AUTH_SECRET) {
  process.env.BETTER_AUTH_SECRET = 'test-only-better-auth-secret-32chars!!';
}
if (!process.env.BETTER_AUTH_URL) {
  process.env.BETTER_AUTH_URL = 'http://127.0.0.1:3001';
}
// Integration inject() uses these origins. Force them so ambient shell variables
// (which dotenv does not override) cannot poison the isolated test harness.
process.env.AUTH_TRUSTED_ORIGINS =
  'http://localhost:3000,http://localhost:3002,http://localhost:5173';
process.env.API_CORS_ORIGINS =
  'http://localhost:3000,http://localhost:3002,http://localhost:5173';
process.env.AUTH_REQUIRE_EMAIL_VERIFICATION ??= 'false';
process.env.AUTH_EMAIL_DELIVERY_ENABLED ??= 'false';
// Force-enable auth rate limits for the API test harness. Ambient shell values
// (e.g. Playwright webServer AUTH_RATE_LIMIT_ENABLED=false) must not disable
// Better Auth abuse protection under test. Suites that need limits off already
// pass authConfig.rateLimitEnabled: false after loadApiConfig merges.
process.env.AUTH_RATE_LIMIT_ENABLED = 'true';
