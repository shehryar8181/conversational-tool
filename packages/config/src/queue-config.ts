import { getOptionalEnv } from './runtime-config.js';
import { loadRuntimeConfig } from './runtime-config.js';

export interface QueueConfig {
  prefix: string;
  defaultAttempts: number;
  defaultBackoffMs: number;
  defaultConcurrency: number;
  removeOnComplete: number;
  removeOnFail: number;
  workerConcurrency: number;
  workerShutdownTimeoutMs: number;
  systemPingTimeoutMs: number;
}

function parsePositiveInt(value: string | undefined, fallback: number): number {
  if (value === undefined) {
    return fallback;
  }
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function loadQueueConfig(options?: { test?: boolean }): QueueConfig {
  const runtime = loadRuntimeConfig('queue');
  // Explicit `{ test: false }` forces the development prefix even when NODE_ENV=test
  // (Vitest), so callers can assert development vs test namespace separation.
  const useTestPrefix =
    options?.test === true || (options?.test !== false && runtime.environment === 'test');

  const defaultPrefix = useTestPrefix
    ? (getOptionalEnv('QUEUE_TEST_PREFIX') ?? 'project:test')
    : (getOptionalEnv('QUEUE_PREFIX') ??
      `project:${runtime.environment === 'test' ? 'development' : runtime.environment}`);

  return {
    prefix: defaultPrefix,
    defaultAttempts: parsePositiveInt(getOptionalEnv('QUEUE_DEFAULT_ATTEMPTS'), 3),
    defaultBackoffMs: parsePositiveInt(getOptionalEnv('QUEUE_DEFAULT_BACKOFF_MS'), 500),
    defaultConcurrency: parsePositiveInt(getOptionalEnv('QUEUE_DEFAULT_CONCURRENCY'), 2),
    removeOnComplete: parsePositiveInt(getOptionalEnv('QUEUE_REMOVE_ON_COMPLETE'), 100),
    removeOnFail: parsePositiveInt(getOptionalEnv('QUEUE_REMOVE_ON_FAIL'), 500),
    workerConcurrency: parsePositiveInt(getOptionalEnv('WORKER_CONCURRENCY'), 2),
    workerShutdownTimeoutMs: parsePositiveInt(getOptionalEnv('WORKER_SHUTDOWN_TIMEOUT_MS'), 15_000),
    systemPingTimeoutMs: parsePositiveInt(getOptionalEnv('QUEUE_SYSTEM_PING_TIMEOUT_MS'), 5_000),
  };
}
