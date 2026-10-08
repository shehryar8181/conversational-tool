#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';

import { getInfraDefaults, getRepoRoot, loadEnvFile } from './load-env.mjs';
import { runHealthChecks } from './health-check.mjs';

const repoRoot = getRepoRoot();
const command = process.argv[2];

function fail(message) {
  console.error(`Error: ${message}`);
  process.exit(1);
}

function runCompose(args, options = {}) {
  const result = spawnSync('docker', ['compose', ...args], {
    cwd: repoRoot,
    stdio: options.capture ? 'pipe' : 'inherit',
    encoding: 'utf8',
    shell: false,
    env: process.env,
  });

  if (result.error) {
    fail(
      `Failed to run Docker Compose (${result.error.message}). Is Docker Desktop installed and running?`,
    );
  }

  if (result.status !== 0) {
    if (options.capture && result.stderr) {
      console.error(result.stderr.trim());
    }
    fail(`docker compose ${args.join(' ')} failed (exit ${result.status}).`);
  }

  return result;
}

function ensureDockerAvailable() {
  const docker = spawnSync('docker', ['version'], {
    encoding: 'utf8',
    shell: false,
  });
  if (docker.error || docker.status !== 0) {
    fail(
      'Docker is not available. Install Docker Desktop, start it, then retry. Suggested: open Docker Desktop, then run `pnpm infra:up`.',
    );
  }

  const compose = spawnSync('docker', ['compose', 'version'], {
    encoding: 'utf8',
    shell: false,
  });
  if (compose.error || compose.status !== 0) {
    fail(
      'Docker Compose is not available. Update Docker Desktop so `docker compose` works, then retry.',
    );
  }
}

async function confirmReset() {
  if (process.env.INFRA_RESET_CONFIRM === 'yes') {
    console.log('INFRA_RESET_CONFIRM=yes detected; proceeding without interactive prompt.');
    return true;
  }

  if (!input.isTTY) {
    fail(
      'Reset refused in non-interactive mode. Re-run with INFRA_RESET_CONFIRM=yes to destroy local volumes intentionally.',
    );
  }

  console.warn('This will permanently delete local PostgreSQL and Redis development data.');
  const rl = createInterface({ input, output });
  try {
    const answer = await rl.question('Type RESET to continue: ');
    return answer.trim() === 'RESET';
  } finally {
    rl.close();
  }
}

async function main() {
  if (!command) {
    fail(
      'Missing command. Use: up | down | restart | status | logs | reset | health | persist-test',
    );
  }

  loadEnvFile();
  ensureDockerAvailable();

  switch (command) {
    case 'up': {
      console.log('Starting local PostgreSQL and Redis...');
      runCompose(['up', '-d']);
      console.log('Infrastructure started. Run `pnpm infra:health` to verify readiness.');
      break;
    }
    case 'down': {
      console.log('Stopping local infrastructure (volumes preserved)...');
      runCompose(['down']);
      console.log('Containers stopped. Named volumes were not removed.');
      break;
    }
    case 'restart': {
      console.log('Restarting local infrastructure...');
      runCompose(['down']);
      runCompose(['up', '-d']);
      console.log('Infrastructure restarted. Run `pnpm infra:health` to verify readiness.');
      break;
    }
    case 'status': {
      runCompose(['ps']);
      break;
    }
    case 'logs': {
      runCompose(['logs', '--tail=100']);
      break;
    }
    case 'reset': {
      const confirmed = await confirmReset();
      if (!confirmed) {
        fail('Reset cancelled. Volumes were not deleted.');
      }
      console.log('Removing containers and development volumes...');
      runCompose(['down', '-v', '--remove-orphans']);
      console.log('Local PostgreSQL and Redis development data removed.');
      console.log('Recreate with: pnpm infra:up');
      break;
    }
    case 'health': {
      const defaults = getInfraDefaults();
      const result = await runHealthChecks(defaults);
      if (!result.ok) {
        process.exit(1);
      }
      break;
    }
    case 'persist-test': {
      const { runPersistenceTest } = await import('./persist-test.mjs');
      const defaults = getInfraDefaults();
      await runPersistenceTest(defaults);
      break;
    }
    default: {
      fail(`Unknown command "${command}".`);
    }
  }
}

main().catch((error) => {
  fail(error instanceof Error ? error.message : String(error));
});
