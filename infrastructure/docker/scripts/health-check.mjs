import { spawnSync } from 'node:child_process';
import net from 'node:net';

import { getRepoRoot } from './load-env.mjs';

const repoRoot = getRepoRoot();

function run(command, args, options = {}) {
  return spawnSync(command, args, {
    cwd: repoRoot,
    encoding: 'utf8',
    shell: false,
    ...options,
  });
}

function check(label, ok, hint) {
  if (ok) {
    console.log(`✓ ${label}`);
    return true;
  }
  console.error(`✗ ${label}`);
  if (hint) {
    console.error(`  → ${hint}`);
  }
  return false;
}

function isPortOpen(port, host = '127.0.0.1') {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host });
    const done = (result) => {
      socket.removeAllListeners();
      socket.destroy();
      resolve(result);
    };
    socket.setTimeout(2000);
    socket.once('connect', () => done(true));
    socket.once('timeout', () => done(false));
    socket.once('error', () => done(false));
  });
}

function parseDatabaseUrl(url) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'postgresql:' && parsed.protocol !== 'postgres:') {
      return { ok: false, reason: 'protocol must be postgresql:// or postgres://' };
    }
    if (parsed.hostname !== 'localhost' && parsed.hostname !== '127.0.0.1') {
      return {
        ok: false,
        reason: 'host apps should use localhost/127.0.0.1 (not the Docker service name)',
      };
    }
    if (!parsed.port || parsed.port === '5432' || Number.parseInt(parsed.port, 10) > 0) {
      return { ok: true };
    }
    return { ok: false, reason: 'invalid port' };
  } catch {
    return { ok: false, reason: 'URL could not be parsed' };
  }
}

function parseRedisUrl(url) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'redis:' && parsed.protocol !== 'rediss:') {
      return { ok: false, reason: 'protocol must be redis://' };
    }
    if (parsed.hostname !== 'localhost' && parsed.hostname !== '127.0.0.1') {
      return {
        ok: false,
        reason: 'host apps should use localhost/127.0.0.1 (not the Docker service name)',
      };
    }
    return { ok: true };
  } catch {
    return { ok: false, reason: 'URL could not be parsed' };
  }
}

function containerRunning(name) {
  const result = run('docker', ['inspect', '-f', '{{.State.Running}}', name]);
  return result.status === 0 && result.stdout.trim() === 'true';
}

function containerHealthy(name) {
  const result = run('docker', [
    'inspect',
    '-f',
    '{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}',
    name,
  ]);
  return result.status === 0 && result.stdout.trim() === 'healthy';
}

function postgresReady(user, database) {
  const result = run('docker', ['exec', 'saas-postgres', 'pg_isready', '-U', user, '-d', database]);
  return result.status === 0 && result.stdout.includes('accepting connections');
}

function redisReady() {
  const result = run('docker', ['exec', 'saas-redis', 'redis-cli', 'ping']);
  return result.status === 0 && result.stdout.trim() === 'PONG';
}

export async function runHealthChecks(defaults, options = {}) {
  const quiet = options.quiet === true;
  const originalLog = console.log;
  const originalError = console.error;
  if (quiet) {
    console.log = () => undefined;
    console.error = () => undefined;
  }

  let ok = true;

  try {
    const docker = run('docker', ['version']);
    ok =
      check(
        'Docker is installed and available',
        docker.status === 0,
        'Start Docker Desktop, then run `pnpm infra:up`.',
      ) && ok;

    const compose = run('docker', ['compose', 'version']);
    ok =
      check(
        'Docker Compose is available',
        compose.status === 0,
        'Update Docker Desktop so `docker compose version` works.',
      ) && ok;

    ok =
      check(
        'PostgreSQL container is running',
        containerRunning('saas-postgres'),
        'Run `pnpm infra:up`. If the port is busy, free host port 5432 or set POSTGRES_PORT.',
      ) && ok;

    ok =
      check(
        'PostgreSQL health status is healthy',
        containerHealthy('saas-postgres'),
        'Inspect with `pnpm infra:logs` and `docker inspect saas-postgres`.',
      ) && ok;

    ok =
      check(
        'PostgreSQL accepts connections',
        postgresReady(defaults.POSTGRES_USER, defaults.POSTGRES_DB),
        'Wait a few seconds and retry `pnpm infra:health`, or check credentials in `.env`.',
      ) && ok;

    ok =
      check(
        'Redis container is running',
        containerRunning('saas-redis'),
        'Run `pnpm infra:up`. If the port is busy, free host port 6379 or set REDIS_PORT.',
      ) && ok;

    ok =
      check(
        'Redis health status is healthy',
        containerHealthy('saas-redis'),
        'Inspect with `pnpm infra:logs` and `docker inspect saas-redis`.',
      ) && ok;

    ok =
      check(
        'Redis responds to PING',
        redisReady(),
        'Retry `pnpm infra:health` or reset with `pnpm infra:reset` if the volume is corrupted.',
      ) && ok;

    const postgresPort = Number.parseInt(defaults.POSTGRES_PORT, 10);
    const redisPort = Number.parseInt(defaults.REDIS_PORT, 10);

    ok =
      check(
        `Host port ${postgresPort} is reachable for PostgreSQL`,
        await isPortOpen(postgresPort),
        `Port ${postgresPort} may be occupied by another process. Stop the other service or change POSTGRES_PORT.`,
      ) && ok;

    ok =
      check(
        `Host port ${redisPort} is reachable for Redis`,
        await isPortOpen(redisPort),
        `Port ${redisPort} may be occupied by another process. Stop the other service or change REDIS_PORT.`,
      ) && ok;

    const dbUrl = parseDatabaseUrl(defaults.DATABASE_URL);
    ok =
      check(
        'DATABASE_URL is structurally valid for host local development',
        dbUrl.ok,
        dbUrl.reason
          ? `${dbUrl.reason}. Example: postgresql://saas_dev:***@localhost:5432/conversational_tool`
          : 'Fix DATABASE_URL in `.env`.',
      ) && ok;

    const redisUrl = parseRedisUrl(defaults.REDIS_URL);
    ok =
      check(
        'REDIS_URL is structurally valid for host local development',
        redisUrl.ok,
        redisUrl.reason
          ? `${redisUrl.reason}. Example: redis://localhost:6379`
          : 'Fix REDIS_URL in `.env`.',
      ) && ok;

    if (ok) {
      console.log('\nInfrastructure health checks passed.');
    } else {
      console.error('\nInfrastructure health checks failed.');
    }

    return { ok };
  } finally {
    if (quiet) {
      console.log = originalLog;
      console.error = originalError;
    }
  }
}
