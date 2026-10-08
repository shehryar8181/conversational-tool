import { spawnSync } from 'node:child_process';

import { getRepoRoot } from './load-env.mjs';
import { runHealthChecks } from './health-check.mjs';

const repoRoot = getRepoRoot();
const MARKER_TABLE = 'm2_infra_persist_check';
const MARKER_KEY = 'm2:infra:persist-check';
const MARKER_VALUE = `persist-${Date.now()}`;

function run(command, args) {
  return spawnSync(command, args, {
    cwd: repoRoot,
    encoding: 'utf8',
    shell: false,
  });
}

function fail(message) {
  throw new Error(message);
}

function compose(args) {
  const result = run('docker', ['compose', ...args]);
  if (result.status !== 0) {
    fail(`docker compose ${args.join(' ')} failed: ${result.stderr || result.stdout}`);
  }
}

function execPostgres(sql, user, database) {
  const result = run('docker', [
    'exec',
    '-e',
    'PGPASSWORD',
    'saas-postgres',
    'psql',
    '-U',
    user,
    '-d',
    database,
    '-v',
    'ON_ERROR_STOP=1',
    '-tAc',
    sql,
  ]);
  if (result.status !== 0) {
    fail(`PostgreSQL command failed: ${result.stderr || result.stdout}`);
  }
  return result.stdout.trim();
}

function execRedis(...args) {
  const result = run('docker', ['exec', 'saas-redis', 'redis-cli', ...args]);
  if (result.status !== 0) {
    fail(`Redis command failed: ${result.stderr || result.stdout}`);
  }
  return result.stdout.trim();
}

export async function runPersistenceTest(defaults) {
  process.env.PGPASSWORD = defaults.POSTGRES_PASSWORD;

  console.log('Running volume persistence validation (temporary test data only)...');

  const before = await runHealthChecks(defaults);
  if (!before.ok) {
    fail('Infrastructure must be healthy before persistence testing. Run `pnpm infra:up`.');
  }

  execPostgres(
    `CREATE TABLE IF NOT EXISTS ${MARKER_TABLE} (id int PRIMARY KEY, note text); TRUNCATE ${MARKER_TABLE}; INSERT INTO ${MARKER_TABLE} (id, note) VALUES (1, '${MARKER_VALUE}');`,
    defaults.POSTGRES_USER,
    defaults.POSTGRES_DB,
  );
  execRedis('SET', MARKER_KEY, MARKER_VALUE);

  console.log('Stopping containers (volumes preserved)...');
  compose(['down']);

  console.log('Starting containers again...');
  compose(['up', '-d']);

  // Wait for healthy state
  for (let attempt = 1; attempt <= 30; attempt += 1) {
    const health = await runHealthChecks(defaults, { quiet: true });
    if (health.ok) {
      console.log(`Infrastructure healthy again after ${attempt} check(s).`);
      break;
    }
    if (attempt === 30) {
      await runHealthChecks(defaults);
      fail('Infrastructure did not become healthy after restart.');
    }
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }

  const pgValue = execPostgres(
    `SELECT note FROM ${MARKER_TABLE} WHERE id = 1;`,
    defaults.POSTGRES_USER,
    defaults.POSTGRES_DB,
  );
  const redisValue = execRedis('GET', MARKER_KEY);

  if (pgValue !== MARKER_VALUE) {
    fail('PostgreSQL persistence check failed: marker value missing after restart.');
  }
  if (redisValue !== MARKER_VALUE) {
    fail('Redis persistence check failed: marker value missing after restart.');
  }

  console.log('Persistence confirmed. Cleaning temporary test data...');
  execPostgres(
    `DROP TABLE IF EXISTS ${MARKER_TABLE};`,
    defaults.POSTGRES_USER,
    defaults.POSTGRES_DB,
  );
  execRedis('DEL', MARKER_KEY);

  console.log('Persistence validation passed. Temporary markers removed.');
}
