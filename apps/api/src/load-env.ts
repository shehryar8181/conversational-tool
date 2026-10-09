import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { config as loadDotenv } from 'dotenv';

/**
 * Load the monorepo root `.env` for local API development.
 * Walks upward from this file so both `tsx src/server.ts` and `node dist/server.js` resolve correctly.
 */
function resolveRepoEnvPath(): string | null {
  let current = path.dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 8; i += 1) {
    const candidate = path.join(current, '.env');
    if (fs.existsSync(candidate)) {
      return candidate;
    }
    const parent = path.dirname(current);
    if (parent === current) {
      break;
    }
    current = parent;
  }
  return null;
}

const envPath = resolveRepoEnvPath();
if (envPath) {
  loadDotenv({ path: envPath });
}
