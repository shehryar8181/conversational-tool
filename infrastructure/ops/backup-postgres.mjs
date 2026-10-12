#!/usr/bin/env node
/**
 * PostgreSQL logical backup helper (M55).
 *
 * Creates a custom-format dump. Refuses implicit output paths.
 * Never prints database credentials.
 *
 * Host mode (pg_dump on PATH):
 *   node infrastructure/ops/backup-postgres.mjs --out infrastructure/ops/backups
 *
 * Docker mode (pg_dump inside a running Postgres container):
 *   BACKUP_MODE=docker node infrastructure/ops/backup-postgres.mjs \
 *     --out infrastructure/ops/backups --container conversational-tool-production-postgres-1
 */

import { spawn } from 'node:child_process';
import { mkdir, chmod, rename, stat, unlink } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function parseArgs(argv) {
  const out = { outDir: null, container: null, databaseUrl: null, help: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--out') out.outDir = argv[++i];
    else if (arg === '--container') out.container = argv[++i];
    else if (arg === '--database-url') out.databaseUrl = argv[++i];
    else if (arg === '--help' || arg === '-h') out.help = true;
  }
  return out;
}

function redactUrl(value) {
  try {
    const url = new URL(value);
    if (url.password) url.password = '***';
    return url.toString();
  } catch {
    return '[unparseable-database-url]';
  }
}

function run(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      stdio: options.stdio ?? ['ignore', 'inherit', 'inherit'],
      env: options.env ?? process.env,
      shell: false,
    });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${command} exited with code ${code ?? 'unknown'}`));
    });
  });
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log(`Usage:
  node infrastructure/ops/backup-postgres.mjs --out <directory> [--database-url <url>]
  BACKUP_MODE=docker ... --out <directory> --container <name>

Requires pg_dump (host mode) or Docker + pg_dump in the Postgres image (docker mode).
`);
    return;
  }

  if (!args.outDir) {
    throw new Error('Missing --out <directory>. Refusing to write backups to an implicit path.');
  }

  const outDir = path.isAbsolute(args.outDir) ? args.outDir : path.join(root, args.outDir);
  await mkdir(outDir, { recursive: true });

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const finalPath = path.join(outDir, `postgres-${stamp}.dump`);
  const tempPath = `${finalPath}.partial`;
  const mode = (process.env.BACKUP_MODE ?? 'host').toLowerCase();

  try {
    if (mode === 'docker') {
      const container = args.container ?? process.env.BACKUP_POSTGRES_CONTAINER;
      if (!container) {
        throw new Error('Docker backup mode requires --container or BACKUP_POSTGRES_CONTAINER.');
      }
      const db = process.env.POSTGRES_DB;
      const user = process.env.POSTGRES_USER;
      if (!db || !user) {
        throw new Error('Docker backup mode requires POSTGRES_DB and POSTGRES_USER.');
      }
      const remote = `/tmp/backup-${stamp}.dump`;
      await run('docker', ['exec', container, 'pg_dump', '-U', user, '-d', db, '-Fc', '-f', remote]);
      await run('docker', ['cp', `${container}:${remote}`, tempPath]);
      await run('docker', ['exec', container, 'rm', '-f', remote]);
    } else {
      const databaseUrl = args.databaseUrl ?? process.env.DATABASE_URL;
      if (!databaseUrl) {
        throw new Error('DATABASE_URL is required for host backup mode.');
      }
      console.log(`[backup] target ${redactUrl(databaseUrl)}`);
      await run('pg_dump', [`--dbname=${databaseUrl}`, '--format=custom', `--file=${tempPath}`]);
    }

    const info = await stat(tempPath);
    if (!info.isFile() || info.size < 16) {
      throw new Error('Backup artifact is missing or too small; refusing to finalize.');
    }

    await rename(tempPath, finalPath);
    try {
      await chmod(finalPath, 0o600);
    } catch {
      // Windows may ignore POSIX modes.
    }
    console.log(`[backup] wrote ${finalPath} (${info.size} bytes)`);
  } catch (error) {
    await unlink(tempPath).catch(() => undefined);
    throw error;
  }
}

main().catch((error) => {
  console.error('[backup] failed:', error instanceof Error ? error.message : error);
  process.exit(1);
});
