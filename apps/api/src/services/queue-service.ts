import {
  createQueueManager,
  QueueError,
  type EnqueueResult,
  type NotificationEmailDeliverPayload,
  type PrivacyExportPayload,
  type PrivacyPurgePayload,
  type QueueManager,
  type SystemPingResult,
  type UsagePersistPayload,
} from '@project/queue';

/**
 * API-level queue producer. Hides BullMQ details from HTTP handlers.
 * Does not execute jobs — Redis unavailability fails the enqueue clearly.
 */
export class ApiQueueService {
  private readonly manager: QueueManager;
  private connected = false;

  constructor(manager: QueueManager = createQueueManager()) {
    this.manager = manager;
  }

  async connect(): Promise<void> {
    await this.manager.connect();
    this.connected = true;
  }

  isConnected(): boolean {
    return this.connected;
  }

  async enqueueSystemPing(message: string): Promise<EnqueueResult> {
    this.assertConnected();
    try {
      return await this.manager.enqueueSystemPing(message);
    } catch (error) {
      if (error instanceof QueueError) {
        throw error;
      }
      throw new QueueError('INFRASTRUCTURE', 'Failed to enqueue background job.', {
        retryable: true,
        cause: error,
      });
    }
  }

  async enqueueUsagePersist(payload: UsagePersistPayload): Promise<EnqueueResult> {
    this.assertConnected();
    try {
      return await this.manager.enqueueUsagePersist(payload);
    } catch (error) {
      if (error instanceof QueueError) {
        throw error;
      }
      throw new QueueError('INFRASTRUCTURE', 'Failed to enqueue usage persist job.', {
        retryable: true,
        cause: error,
      });
    }
  }

  async enqueueNotificationEmailDeliver(
    payload: NotificationEmailDeliverPayload,
  ): Promise<EnqueueResult> {
    this.assertConnected();
    try {
      return await this.manager.enqueueNotificationEmailDeliver(payload);
    } catch (error) {
      if (error instanceof QueueError) {
        throw error;
      }
      throw new QueueError('INFRASTRUCTURE', 'Failed to enqueue notification email job.', {
        retryable: true,
        cause: error,
      });
    }
  }

  async enqueuePrivacyExport(payload: PrivacyExportPayload): Promise<EnqueueResult> {
    this.assertConnected();
    try {
      return await this.manager.enqueuePrivacyExport(payload);
    } catch (error) {
      if (error instanceof QueueError) {
        throw error;
      }
      throw new QueueError('INFRASTRUCTURE', 'Failed to enqueue privacy export job.', {
        retryable: true,
        cause: error,
      });
    }
  }

  async enqueuePrivacyPurge(payload: PrivacyPurgePayload): Promise<EnqueueResult> {
    this.assertConnected();
    try {
      return await this.manager.enqueuePrivacyPurge(payload);
    } catch (error) {
      if (error instanceof QueueError) {
        throw error;
      }
      throw new QueueError('INFRASTRUCTURE', 'Failed to enqueue privacy purge job.', {
        retryable: true,
        cause: error,
      });
    }
  }

  async enqueuePrivacyRetentionCleanup(): Promise<EnqueueResult> {
    this.assertConnected();
    try {
      return await this.manager.enqueuePrivacyRetentionCleanup();
    } catch (error) {
      if (error instanceof QueueError) {
        throw error;
      }
      throw new QueueError('INFRASTRUCTURE', 'Failed to enqueue privacy retention job.', {
        retryable: true,
        cause: error,
      });
    }
  }


  /**
   * Test/dev helper — waits for a job result. Not exposed as a public API.
   */
  async waitForSystemPingResult(jobId: string, timeoutMs = 15_000): Promise<SystemPingResult> {
    this.assertConnected();
    return this.manager.waitForJobResult<SystemPingResult>(jobId, timeoutMs);
  }

  getManager(): QueueManager {
    return this.manager;
  }

  async close(): Promise<void> {
    this.connected = false;
    await this.manager.close();
  }

  private assertConnected(): void {
    if (!this.connected) {
      throw new QueueError('CONFIGURATION', 'Queue service is not connected.', {
        retryable: false,
      });
    }
  }
}

export function createApiQueueService(): ApiQueueService {
  return new ApiQueueService();
}
