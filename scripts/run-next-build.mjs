#!/usr/bin/env node
/**
 * Run `next build` for the current package cwd.
 * On Windows, preload a junction fallback so standalone file tracing does not
 * hard-fail with EPERM when symlinks are unavailable (Developer Mode off).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const scriptsDir = path.dirname(fileURLToPath(import.meta.url));
const shimPath = path.join(scriptsDir, 'win32-symlink-junction-shim.cjs');

let nextBin;
try {
  nextBin = require.resolve('next/dist/bin/next', { paths: [process.cwd()] });
} catch {
  console.error('[run-next-build] Unable to resolve next/dist/bin/next from', process.cwd());
  process.exit(1);
}

if (process.platform === 'win32') {
  // Prior EPERM failures can leave a half-written standalone tree that causes
  // Next invariants on the next attempt; clear only that output, not the whole .next cache.
  const standaloneDir = path.join(process.cwd(), '.next', 'standalone');
  if (existsSync(standaloneDir)) {
    rmSync(standaloneDir, { recursive: true, force: true });
  }
}

const args =
  process.platform === 'win32'
    ? ['--require', shimPath, nextBin, 'build']
    : [nextBin, 'build'];

const result = spawnSync(process.execPath, args, {
  cwd: process.cwd(),
  env: process.env,
  stdio: 'inherit',
  shell: false,
});

process.exit(result.status ?? 1);
