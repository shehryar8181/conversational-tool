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
process.env.AUTH_REQUIRE_EMAIL_VERIFICATION ??= 'false';
process.env.AUTH_EMAIL_DELIVERY_ENABLED ??= 'false';
process.env.AUTH_RATE_LIMIT_ENABLED ??= 'true';
