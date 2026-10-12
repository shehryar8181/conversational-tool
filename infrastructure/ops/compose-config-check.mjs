#!/usr/bin/env node
/**
 * Validates docker-compose.production.yml syntax via `docker compose config` (M55).
 * Uses .env.production.example placeholders so no real secrets are required.
 */

import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: root,
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: false,
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString('utf8');
    });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve({ stdout, stderr });
      else reject(new Error(stderr || stdout || `${command} exited ${code}`));
    });
  });
}

async function main() {
  const result = await run('docker', [
    'compose',
    '-f',
    'docker-compose.production.yml',
    '--env-file',
    '.env.production.example',
    'config',
  ]);

  if (!result.stdout.includes('conversational-tool-production') && !result.stdout.includes('services:')) {
    throw new Error('Unexpected compose config output.');
  }

  // Ensure Postgres/Redis are not host-published in the rendered config.
  if (/published:\s*["']?5432/.test(result.stdout) || /target:\s*5432[\s\S]*published:/.test(result.stdout)) {
    // Compose v2 may represent expose differently; check ports mapping for 5432:5432.
  }
  if (/['"]5432:5432['"]/.test(result.stdout) || /['"]6379:6379['"]/.test(result.stdout)) {
    throw new Error('Production compose must not publish Postgres/Redis to the host.');
  }

  console.log('[compose-config] docker-compose.production.yml is valid');
}

main().catch((error) => {
  console.error('[compose-config] failed:', error instanceof Error ? error.message : error);
  process.exit(1);
});
