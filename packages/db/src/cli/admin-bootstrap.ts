#!/usr/bin/env node
/**
 * Operator CLI: grant the initial SUPER_ADMIN to an existing eligible user.
 *
 * Usage:
 *   pnpm admin:bootstrap -- --email admin@example.com --confirm
 *   pnpm admin:bootstrap -- --email admin@example.com --confirm --allow-unverified
 *
 * Never creates passwords or customer accounts.
 */
import '../load-root-env.js';

import { loadDatabaseConfig, loadRuntimeConfig } from '@project/config';

import { bootstrapInitialAdmin, isBootstrapError } from '../admin/bootstrap-initial-admin.js';
import { createDatabase } from '../client/connection.js';

function printUsage(): void {
  console.error(`Usage:
  pnpm admin:bootstrap -- --email <existing-user-email> --confirm [--allow-unverified]

Options:
  --email <email>         Existing account email (required)
  --confirm               Explicit confirmation (required)
  --allow-unverified      Development/test only: allow unverified email
`);
}

function parseArgs(argv: string[]): {
  email?: string;
  confirm: boolean;
  allowUnverified: boolean;
  help: boolean;
} {
  let email: string | undefined;
  let confirm = false;
  let allowUnverified = false;
  let help = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      help = true;
    } else if (arg === '--confirm') {
      confirm = true;
    } else if (arg === '--allow-unverified') {
      allowUnverified = true;
    } else if (arg === '--email') {
      email = argv[i + 1];
      i += 1;
    } else if (arg?.startsWith('--email=')) {
      email = arg.slice('--email='.length);
    }
  }

  return { email, confirm, allowUnverified, help };
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || !args.email) {
    printUsage();
    process.exitCode = args.help ? 0 : 1;
    return;
  }

  const runtime = loadRuntimeConfig('api');
  const database = createDatabase(loadDatabaseConfig());

  try {
    const result = await bootstrapInitialAdmin(database.db, {
      email: args.email,
      confirm: args.confirm,
      environment: runtime.environment,
      allowUnverified: args.allowUnverified,
    });

    console.log(
      JSON.stringify({
        status: 'ok',
        adminUserId: result.adminUser.id,
        userId: result.userId,
        email: result.email,
        role: result.adminUser.role,
        usedUnverifiedOverride: result.usedUnverifiedOverride,
        auditAction: result.auditLog.action,
      }),
    );
  } catch (error) {
    if (isBootstrapError(error)) {
      console.error(
        JSON.stringify({
          status: 'error',
          code: error.code,
          message: error.message,
        }),
      );
      process.exitCode = 1;
      return;
    }

    console.error(
      JSON.stringify({
        status: 'error',
        code: 'BOOTSTRAP_FAILED',
        message: 'Admin bootstrap failed.',
      }),
    );
    process.exitCode = 1;
  } finally {
    await database.close().catch(() => undefined);
  }
}

void main();
