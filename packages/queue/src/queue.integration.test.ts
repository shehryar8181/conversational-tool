import './load-root-env.js';

import { afterEach, describe, expect, it } from 'vitest';

import { loadQueueConfig } from '@project/config';

import { QueueError } from './errors/queue-error.js';
import { SYSTEM_PING_JOB, type SystemPingResult } from './jobs/system-ping.js';
import { SYSTEM_ALWAYS_FAIL_JOB, SYSTEM_RETRY_ONCE_JOB } from './jobs/test-jobs.js';
import {
  createTestQueueEnvironment,
  type TestQueueEnvironment,
} from './testing/create-test-queue-environment.js';

describe('queue integration', () => {
  let env: TestQueueEnvironment | undefined;

  afterEach(async () => {
    if (env) {
      await env.close();
      env = undefined;
    }
  });

  it('uses a test queue prefix distinct from development', () => {
    const development = loadQueueConfig({ test: false });
    const test = loadQueueConfig({ test: true });
    expect(test.prefix).toContain('test');
    expect(test.prefix).not.toBe(development.prefix);
  });

  it('enqueues and processes system.ping with a retrievable result', async () => {
    env = await createTestQueueEnvironment();
    expect(env.worker.getState()).toBe('READY');

    const enqueued = await env.manager.enqueueSystemPing('hello-m4');
    const result = await env.manager.waitForJobResult<SystemPingResult>(enqueued.jobId, 20_000);

    expect(enqueued.jobName).toBe(SYSTEM_PING_JOB);
    expect(result.message).toBe('hello-m4');
    expect(result.processedAt).toBeTruthy();
  }, 60_000);

  it('rejects invalid system.ping payloads before enqueue', async () => {
    env = await createTestQueueEnvironment();

    await expect(
      env.manager.addJob(SYSTEM_PING_JOB, { message: '' } as never),
    ).rejects.toBeInstanceOf(QueueError);
  }, 60_000);

  it('rejects unknown job types without crashing the worker', async () => {
    env = await createTestQueueEnvironment();
    const queue = env.manager.getQueue();
    const job = await queue.add('system.unknown', { anything: true }, { attempts: 1 });

    await expect(env.manager.waitForJobResult(job.id!, 15_000)).rejects.toThrow();
    expect(env.worker.getState()).toBe('READY');
  }, 60_000);

  it('retries a deterministic first-attempt failure then succeeds', async () => {
    env = await createTestQueueEnvironment();
    const enqueued = await env.manager.addJob(SYSTEM_RETRY_ONCE_JOB, {});
    const result = await env.manager.waitForJobResult<{ ok: true; attemptsMade: number }>(
      enqueued.jobId,
      20_000,
    );

    expect(result.ok).toBe(true);
    expect(result.attemptsMade).toBeGreaterThanOrEqual(1);
    expect(env.worker.getState()).toBe('READY');
  }, 60_000);

  it('honors finite attempts for permanent failures', async () => {
    env = await createTestQueueEnvironment();
    const enqueued = await env.manager.addJob(SYSTEM_ALWAYS_FAIL_JOB, {});

    await expect(env.manager.waitForJobResult(enqueued.jobId, 20_000)).rejects.toThrow();

    const state = await env.manager.getJobState(enqueued.jobId);
    const attempts = await env.manager.getJobAttemptsMade(enqueued.jobId);
    expect(state).toBe('failed');
    expect(attempts).toBe(3);
    expect(env.worker.getState()).toBe('READY');
  }, 60_000);

  it('rejects malformed payloads without crashing the worker', async () => {
    env = await createTestQueueEnvironment();
    const queue = env.manager.getQueue();
    const job = await queue.add(SYSTEM_PING_JOB, { message: 12345 } as never, { attempts: 1 });

    await expect(env.manager.waitForJobResult(job.id!, 15_000)).rejects.toThrow();
    expect(env.worker.getState()).toBe('READY');
  }, 60_000);

  it('processes multiple jobs', async () => {
    env = await createTestQueueEnvironment();
    const first = await env.manager.enqueueSystemPing('one');
    const second = await env.manager.enqueueSystemPing('two');

    const resultOne = await env.manager.waitForJobResult<SystemPingResult>(first.jobId, 20_000);
    const resultTwo = await env.manager.waitForJobResult<SystemPingResult>(second.jobId, 20_000);

    expect(resultOne.message).toBe('one');
    expect(resultTwo.message).toBe('two');
  }, 60_000);

  it('configures bounded retention and backoff defaults', async () => {
    env = await createTestQueueEnvironment();
    const definitions = env.manager.getDefinitions();
    expect(definitions[SYSTEM_PING_JOB].attempts).toBeGreaterThanOrEqual(1);
    expect(definitions[SYSTEM_PING_JOB].attempts).toBeLessThanOrEqual(10);
    expect(definitions[SYSTEM_PING_JOB].backoffMs).toBeGreaterThan(0);
    expect(definitions[SYSTEM_PING_JOB].removeOnComplete).toBeGreaterThan(0);
    expect(definitions[SYSTEM_PING_JOB].removeOnFail).toBeGreaterThan(
      definitions[SYSTEM_PING_JOB].removeOnComplete,
    );
  }, 60_000);

  it('shuts down the worker cleanly after accepting work', async () => {
    env = await createTestQueueEnvironment();
    const enqueued = await env.manager.enqueueSystemPing('shutdown');
    await env.manager.waitForJobResult<SystemPingResult>(enqueued.jobId, 20_000);

    await env.worker.shutdown();
    expect(env.worker.getState()).toBe('STOPPED');

    await env.manager.obliterateSystemQueue().catch(() => undefined);
    await env.manager.close();
    env = undefined;
  }, 60_000);

  it('isolates namespaces so prefixes cannot collide by construction', async () => {
    const first = await createTestQueueEnvironment();
    const second = await createTestQueueEnvironment();
    env = first;

    expect(first.prefix).not.toBe(second.prefix);

    await second.close();
  }, 60_000);
});
