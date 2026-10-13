import { Queue, QueueEvents, type JobsOptions } from 'bullmq';

import {
  createBullMqConnectionOptions,
  createRedisHandle,
  type RedisClientHandle,
} from '@project/redis';

import { loadQueueRuntimeConfig, type QueueRuntimeConfig } from '../config/queue-runtime-config.js';
import { QueueError } from '../errors/queue-error.js';
import {
  createJobDefinitions,
  SYSTEM_QUEUE_NAME,
  type JobDefinitions,
  type JobPayloadMap,
  type RegisteredJobName,
} from '../jobs/registry.js';
import { SYSTEM_PING_JOB } from '../jobs/system-ping.js';
import { SYSTEM_ALWAYS_FAIL_JOB, SYSTEM_RETRY_ONCE_JOB } from '../jobs/test-jobs.js';
import {
  NOTIFICATION_EMAIL_DELIVER_JOB,
  type NotificationEmailDeliverPayload,
} from '../jobs/notification-email-deliver.js';
import {
  PRIVACY_EXPORT_JOB,
  type PrivacyExportPayload,
} from '../jobs/privacy-export.js';
import {
  PRIVACY_PURGE_JOB,
  type PrivacyPurgePayload,
} from '../jobs/privacy-purge.js';
import { PRIVACY_RETENTION_JOB } from '../jobs/privacy-retention.js';
import { USAGE_PERSIST_JOB, type UsagePersistPayload } from '../jobs/usage-persist.js';

export interface EnqueueResult {
  jobId: string;
  queueName: string;
  jobName: string;
}

export interface QueueManagerOptions {
  runtime?: QueueRuntimeConfig;
  /** When true, allow enqueueing test-only jobs */
  enableTestJobs?: boolean;
}

/**
 * Centralized BullMQ queue access. Application modules must not instantiate Queue directly.
 */
export class QueueManager {
  private readonly runtime: QueueRuntimeConfig;
  private readonly definitions: JobDefinitions;
  private readonly verifyHandle: RedisClientHandle;
  private readonly queues = new Map<string, Queue>();
  private queueEvents: QueueEvents | undefined;
  private closed = false;

  constructor(options: QueueManagerOptions = {}) {
    this.runtime =
      options.runtime ??
      loadQueueRuntimeConfig({
        enableTestJobs: options.enableTestJobs,
        test: options.enableTestJobs,
      });
    this.definitions = createJobDefinitions(this.runtime.queue);
    // Separate verification client — BullMQ owns its own connections via options.
    this.verifyHandle = createRedisHandle('QUEUE_PRODUCER', this.runtime.redis);
  }

  get prefix(): string {
    return this.runtime.queue.prefix;
  }

  getDefinitions(): JobDefinitions {
    return this.definitions;
  }

  private producerConnection() {
    return createBullMqConnectionOptions(this.runtime.redis, 'QUEUE_PRODUCER');
  }

  private eventsConnection() {
    return createBullMqConnectionOptions(this.runtime.redis, 'WORKER');
  }

  async connect(): Promise<void> {
    await this.verifyHandle.connect();
    await this.verifyHandle.client.ping();
  }

  getQueue(queueName: typeof SYSTEM_QUEUE_NAME = SYSTEM_QUEUE_NAME): Queue {
    this.assertOpen();
    const existing = this.queues.get(queueName);
    if (existing) {
      return existing;
    }

    const queue = new Queue(queueName, {
      connection: this.producerConnection(),
      prefix: this.runtime.queue.prefix,
      defaultJobOptions: {
        attempts: this.runtime.queue.defaultAttempts,
        backoff: {
          type: 'exponential',
          delay: this.runtime.queue.defaultBackoffMs,
        },
        removeOnComplete: this.runtime.queue.removeOnComplete,
        removeOnFail: this.runtime.queue.removeOnFail,
      },
    });

    this.queues.set(queueName, queue);
    return queue;
  }

  private getQueueEvents(): QueueEvents {
    if (!this.queueEvents) {
      this.queueEvents = new QueueEvents(SYSTEM_QUEUE_NAME, {
        connection: this.eventsConnection(),
        prefix: this.runtime.queue.prefix,
      });
    }
    return this.queueEvents;
  }

  async addJob<N extends RegisteredJobName>(
    name: N,
    data: JobPayloadMap[N],
    options?: JobsOptions,
  ): Promise<EnqueueResult> {
    this.assertOpen();

    if (
      (name === SYSTEM_RETRY_ONCE_JOB || name === SYSTEM_ALWAYS_FAIL_JOB) &&
      !this.runtime.enableTestJobs
    ) {
      throw new QueueError('CONFIGURATION', 'Test jobs are not enabled.', { retryable: false });
    }

    const definition = this.definitions[name];
    const parsed = definition.payloadSchema.safeParse(data);
    if (!parsed.success) {
      throw new QueueError('INVALID_PAYLOAD', 'Job payload is invalid.', { retryable: false });
    }

    const queue = this.getQueue(definition.queue);
    const job = await queue.add(name, parsed.data, {
      attempts: definition.attempts,
      backoff: {
        type: 'exponential',
        delay: definition.backoffMs,
      },
      removeOnComplete: definition.removeOnComplete,
      removeOnFail: definition.removeOnFail,
      ...options,
    });

    if (!job.id) {
      throw new QueueError('INFRASTRUCTURE', 'Failed to enqueue job.', { retryable: true });
    }

    return {
      jobId: job.id,
      queueName: definition.queue,
      jobName: name,
    };
  }

  async enqueueSystemPing(message: string): Promise<EnqueueResult> {
    return this.addJob(SYSTEM_PING_JOB, { message });
  }

  /**
   * Enqueue durable AI usage persistence. jobId = attemptId for queue-level dedup.
   */
  async enqueueUsagePersist(payload: UsagePersistPayload): Promise<EnqueueResult> {
    // BullMQ rejects custom job IDs containing `:`.
    return this.addJob(USAGE_PERSIST_JOB, payload, {
      jobId: `usage-${payload.attemptId}`,
    });
  }

  /**
   * Enqueue durable email delivery retry. jobId = deliveryId for queue-level dedup.
   * Payload must never include tokens or message bodies.
   */
  async enqueueNotificationEmailDeliver(
    payload: NotificationEmailDeliverPayload,
  ): Promise<EnqueueResult> {
    return this.addJob(NOTIFICATION_EMAIL_DELIVER_JOB, payload, {
      jobId: `email-${payload.deliveryId}`,
    });
  }

  /** Enqueue customer data export generation. jobId = export request id. */
  async enqueuePrivacyExport(payload: PrivacyExportPayload): Promise<EnqueueResult> {
    return this.addJob(PRIVACY_EXPORT_JOB, payload, {
      jobId: `privacy-export-${payload.exportRequestId}`,
    });
  }

  /** Enqueue account deletion purge. jobId = deletion request id. */
  async enqueuePrivacyPurge(payload: PrivacyPurgePayload): Promise<EnqueueResult> {
    return this.addJob(PRIVACY_PURGE_JOB, payload, {
      jobId: `privacy-purge-${payload.deletionRequestId}`,
    });
  }

  /**
   * Enqueue (or refresh) hourly retention cleanup.
   * Uses a stable repeatable job id so multiple API/worker instances do not stack jobs.
   */
  async enqueuePrivacyRetentionCleanup(): Promise<EnqueueResult> {
    return this.addJob(
      PRIVACY_RETENTION_JOB,
      {},
      {
        jobId: 'privacy-retention-hourly',
        repeat: { every: 60 * 60 * 1000 },
      },
    );
  }

  async waitForJobResult<T = unknown>(jobId: string, timeoutMs = 15_000): Promise<T> {
    const queue = this.getQueue(SYSTEM_QUEUE_NAME);
    const job = await queue.getJob(jobId);
    if (!job) {
      throw new QueueError('INFRASTRUCTURE', 'Job not found.', { retryable: false });
    }

    const events = this.getQueueEvents();
    await events.waitUntilReady();
    return (await job.waitUntilFinished(events, timeoutMs)) as T;
  }

  async getJobState(jobId: string): Promise<string | undefined> {
    const queue = this.getQueue(SYSTEM_QUEUE_NAME);
    const job = await queue.getJob(jobId);
    if (!job) {
      return undefined;
    }
    return job.getState();
  }

  async getJobAttemptsMade(jobId: string): Promise<number | undefined> {
    const queue = this.getQueue(SYSTEM_QUEUE_NAME);
    const job = await queue.getJob(jobId);
    return job?.attemptsMade;
  }

  async getJob(jobId: string) {
    const queue = this.getQueue(SYSTEM_QUEUE_NAME);
    return queue.getJob(jobId);
  }

  async removeJob(jobId: string): Promise<void> {
    const queue = this.getQueue(SYSTEM_QUEUE_NAME);
    const job = await queue.getJob(jobId);
    if (job) {
      await job.remove();
    }
  }

  /**
   * Namespaced cleanup for tests — obliterates only this manager's system queue.
   * Never uses FLUSHALL.
   */
  async obliterateSystemQueue(): Promise<void> {
    const queue = this.getQueue(SYSTEM_QUEUE_NAME);
    await queue.obliterate({ force: true });
  }

  async close(): Promise<void> {
    if (this.closed) {
      return;
    }
    this.closed = true;

    if (this.queueEvents) {
      await this.queueEvents.close().catch(() => undefined);
      this.queueEvents = undefined;
    }

    await Promise.all(
      [...this.queues.values()].map(async (queue) => queue.close().catch(() => undefined)),
    );
    this.queues.clear();
    await this.verifyHandle.close().catch(() => undefined);
  }

  private assertOpen(): void {
    if (this.closed) {
      throw new QueueError('CONFIGURATION', 'Queue manager is closed.', { retryable: false });
    }
  }
}

export function createQueueManager(options?: QueueManagerOptions): QueueManager {
  return new QueueManager(options);
}
