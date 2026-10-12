import { UnrecoverableError, Worker, type Job } from 'bullmq';

import {
  createBullMqConnectionOptions,
  createRedisHandle,
  type RedisClientHandle,
} from '@project/redis';
import { createConsoleLogger, emitQueueTelemetry, type Logger } from '@project/telemetry';

import { loadQueueRuntimeConfig, type QueueRuntimeConfig } from '../config/queue-runtime-config.js';
import { isQueueError, QueueError } from '../errors/queue-error.js';
import { SYSTEM_QUEUE_NAME, createJobDefinitions } from '../jobs/registry.js';
import {
  createProcessorRegistry,
  resolveProcessor,
  type JobProcessor,
} from '../processors/registry.js';
import { assertWorkerTransition, type WorkerReadinessState } from './readiness.js';

export interface WorkerRuntimeOptions {
  runtime?: QueueRuntimeConfig;
  logger?: Logger;
  enableTestJobs?: boolean;
  /** Inject domain processors (e.g. usage.persist with DB). */
  additionalProcessors?: ReadonlyMap<string, JobProcessor> | Record<string, JobProcessor>;
}

/**
 * BullMQ worker composition. Processors are allowlisted — job payloads cannot
 * specify module paths or executable code.
 */
export class WorkerRuntime {
  private readonly runtime: QueueRuntimeConfig;
  private readonly logger: Logger;
  private readonly verifyHandle: RedisClientHandle;
  private readonly processors: ReturnType<typeof createProcessorRegistry>;
  private readonly jobTimeoutMs: Map<string, number>;
  private worker: Worker | undefined;
  private state: WorkerReadinessState = 'STARTING';
  private closed = false;

  constructor(options: WorkerRuntimeOptions = {}) {
    this.runtime =
      options.runtime ??
      loadQueueRuntimeConfig({
        enableTestJobs: options.enableTestJobs,
        test: options.enableTestJobs,
      });
    this.logger = options.logger ?? createConsoleLogger('worker');
    this.verifyHandle = createRedisHandle('GENERAL', this.runtime.redis);
    this.processors = createProcessorRegistry({
      enableTestJobs: this.runtime.enableTestJobs || options.enableTestJobs === true,
      additionalProcessors: options.additionalProcessors,
    });

    const definitions = createJobDefinitions(this.runtime.queue);
    this.jobTimeoutMs = new Map(
      Object.values(definitions).map((definition) => [definition.name, definition.timeoutMs]),
    );
  }

  getState(): WorkerReadinessState {
    return this.state;
  }

  get prefix(): string {
    return this.runtime.queue.prefix;
  }

  private setState(next: WorkerReadinessState): void {
    assertWorkerTransition(this.state, next);
    this.state = next;
    this.logger.info('worker-state', { state: next });
    console.log(`[worker] state=${next}`);
  }

  async start(): Promise<void> {
    if (this.closed) {
      throw new QueueError('CONFIGURATION', 'Worker runtime is closed.', { retryable: false });
    }

    this.setState('STARTING');

    try {
      await this.verifyHandle.connect();
      await this.verifyHandle.client.ping();

      this.worker = new Worker(SYSTEM_QUEUE_NAME, async (job) => this.processJob(job), {
        connection: createBullMqConnectionOptions(this.runtime.redis, 'WORKER'),
        prefix: this.runtime.queue.prefix,
        concurrency: this.runtime.queue.workerConcurrency,
      });

      this.worker.on('completed', (job) => {
        emitQueueTelemetry({
          queueName: SYSTEM_QUEUE_NAME,
          jobName: job.name,
          jobId: job.id ?? 'unknown',
          attempt: job.attemptsMade,
          finalState: 'completed',
        });
        this.logger.info('job-completed', {
          queueName: SYSTEM_QUEUE_NAME,
          jobName: job.name,
          jobId: job.id ?? 'unknown',
          attempt: job.attemptsMade,
        });
      });

      this.worker.on('failed', (job, error) => {
        const category = isQueueError(error) ? error.code : 'UNKNOWN';
        emitQueueTelemetry({
          queueName: SYSTEM_QUEUE_NAME,
          jobName: job?.name ?? 'unknown',
          jobId: job?.id ?? 'unknown',
          attempt: job?.attemptsMade ?? 0,
          finalState: 'failed',
        });
        this.logger.error('job-failed', {
          queueName: SYSTEM_QUEUE_NAME,
          jobName: job?.name ?? 'unknown',
          jobId: job?.id ?? 'unknown',
          attempt: job?.attemptsMade ?? 0,
          errorCategory: category,
        });
      });

      this.worker.on('error', () => {
        this.logger.warn('worker-error', { state: this.state });
      });

      this.setState('READY');
    } catch (error) {
      this.setState('ERROR');
      throw new QueueError(
        'INFRASTRUCTURE',
        'Worker failed to start. Is Redis running? Try `pnpm infra:up` and `pnpm redis:health`.',
        {
          retryable: true,
          cause: error,
        },
      );
    }
  }

  private async processJob(job: Job): Promise<unknown> {
    const started = Date.now();
    const timeoutMs = this.jobTimeoutMs.get(job.name) ?? this.runtime.queue.systemPingTimeoutMs;

    try {
      const processor = resolveProcessor(this.processors, job.name);

      const result = await Promise.race([
        processor(job.data, job),
        new Promise<never>((_resolve, reject) => {
          setTimeout(() => {
            reject(
              new QueueError('TIMEOUT', 'Job execution timed out.', {
                retryable: true,
              }),
            );
          }, timeoutMs);
        }),
      ]);

      this.logger.info('job-processed', {
        queueName: SYSTEM_QUEUE_NAME,
        jobName: job.name,
        jobId: job.id ?? 'unknown',
        attempt: job.attemptsMade,
        durationMs: Date.now() - started,
        success: true,
      });

      return result;
    } catch (error) {
      if (isQueueError(error) && !error.retryable) {
        throw new UnrecoverableError(error.message);
      }
      throw error;
    }
  }

  async shutdown(): Promise<void> {
    if (this.closed) {
      return;
    }

    this.setState('DRAINING');
    this.closed = true;

    const timeoutMs = this.runtime.queue.workerShutdownTimeoutMs;

    try {
      if (this.worker) {
        this.worker.removeAllListeners();
        await Promise.race([
          this.worker.close(),
          new Promise<void>((resolve) => {
            setTimeout(resolve, timeoutMs);
          }),
        ]);
        this.worker = undefined;
      }
    } finally {
      await this.verifyHandle.close().catch(() => undefined);
      this.setState('STOPPED');
    }
  }
}

export function createWorkerRuntime(options?: WorkerRuntimeOptions): WorkerRuntime {
  return new WorkerRuntime(options);
}
