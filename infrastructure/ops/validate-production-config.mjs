#!/usr/bin/env node
/**
 * Validates production configuration guards without starting services (M55).
 * Loads variables from --env-file when provided. Never prints secret values.
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function loadEnvFile(filePath) {
  const absolute = path.isAbsolute(filePath) ? filePath : path.join(root, filePath);
  const text = readFileSync(absolute, 'utf8');
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    // When validating a specific env file, file values win over the ambient shell
    // so a developer's local .env cannot silently poison the fixture check.
    process.env[key] = value;
  }
}

function parseArgs(argv) {
  const out = { envFile: null, help: false };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--env-file') out.envFile = argv[++i];
    else if (argv[i] === '--help' || argv[i] === '-h') out.help = true;
  }
  return out;
}

async function loadGuards() {
  const distUrl = pathToFileURL(
    path.join(root, 'packages/config/dist/production-guards.js'),
  ).href;
  return import(distUrl);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log(`Usage:
  pnpm --filter @project/config build
  node infrastructure/ops/validate-production-config.mjs --env-file .env.production
`);
    return;
  }

  if (args.envFile) {
    loadEnvFile(args.envFile);
  }

  process.env.NODE_ENV = 'production';

  const { assertProductionRuntimeGuards } = await loadGuards();

  const databaseUrl = process.env.DATABASE_URL;
  const redisUrl = process.env.REDIS_URL;
  const authBaseUrl = process.env.BETTER_AUTH_URL;
  const cors = (process.env.API_CORS_ORIGINS ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);

  if (!databaseUrl || !redisUrl) {
    throw new Error('DATABASE_URL and REDIS_URL are required for production validation.');
  }

  assertProductionRuntimeGuards({
    databaseUrl,
    redisUrl,
    authBaseUrl,
    corsOrigins: cors,
    queuePrefix: process.env.QUEUE_PREFIX,
  });

  if (!process.env.BETTER_AUTH_SECRET || process.env.BETTER_AUTH_SECRET.length < 32) {
    throw new Error('BETTER_AUTH_SECRET must be set and at least 32 characters.');
  }

  console.log('[prod-config] validation passed (secrets not displayed)');
}

main().catch((error) => {
  console.error('[prod-config] failed:', error instanceof Error ? error.message : error);
  process.exit(1);
});
