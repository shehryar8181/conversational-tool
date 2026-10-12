#!/usr/bin/env node
/**
 * PostgreSQL restore helper (M55).
 *
 * Restores a custom-format dump into an explicitly confirmed target database.
 * Refuses database names that do not look disposable unless explicitly overridden.
 *
 * Usage:
 *   node infrastructure/ops/restore-postgres.mjs \
 *     --file infrastructure/ops/backups/postgres-….dump \
 *     --database-url postgresql://…/conversational_tool_restore \
 *     --confirm RESTORE
 */

import { spawn } from 'node:child_process';
import { access, constants, stat } from 'node:fs/promises';
import path from 'node:path';

function parseArgs(argv) {
  const out = { file: null, databaseUrl: null, confirm: null, help: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--file') out.file = argv[++i];
    else if (arg === '--database-url') out.databaseUrl = argv[++i];
    else if (arg === '--confirm') out.confirm = argv[++i];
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

function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ['ignore', 'inherit', 'inherit'], shell: false });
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
  node infrastructure/ops/restore-postgres.mjs --file <dump> --database-url <url> --confirm RESTORE

WARNING: Destructive to objects in the target database. Prefer an isolated restore DB.
After restore, confirm connectivity and migration compatibility before pointing applications at it.
`);
    return;
  }

  if (!args.file || !args.databaseUrl) {
    throw new Error('Both --file and --database-url are required.');
  }
  if (args.confirm !== 'RESTORE') {
    throw new Error('Refusing to restore without --confirm RESTORE.');
  }

  const filePath = path.resolve(args.file);
  await access(filePath, constants.R_OK);
  const info = await stat(filePath);
  if (!info.isFile() || info.size < 16) {
    throw new Error('Backup file is missing or too small.');
  }

  let parsed;
  try {
    parsed = new URL(args.databaseUrl);
  } catch {
    throw new Error('DATABASE URL is malformed.');
  }

  const dbName = parsed.pathname.replace(/^\//, '');
  const disposable = /_restore|_tmp|_test|_copy/i.test(dbName);
  if (!disposable && process.env.RESTORE_ALLOW_PRODUCTION_NAME !== 'true') {
    throw new Error(
      `Refusing to restore into database "${dbName}". Use a disposable name containing _restore/_test/_tmp/_copy, or set RESTORE_ALLOW_PRODUCTION_NAME=true with extreme care.`,
    );
  }

  console.log(`[restore] file ${filePath} (${info.size} bytes)`);
  console.log(`[restore] target ${redactUrl(args.databaseUrl)}`);
  console.warn('[restore] This operation is destructive to the target database objects.');

  await run('pg_restore', [
    `--dbname=${args.databaseUrl}`,
    '--clean',
    '--if-exists',
    '--no-owner',
    '--no-acl',
    filePath,
  ]);

  console.log('[restore] completed. Verify application connectivity and migration state next.');
}

main().catch((error) => {
  console.error('[restore] failed:', error instanceof Error ? error.message : error);
  process.exit(1);
});
