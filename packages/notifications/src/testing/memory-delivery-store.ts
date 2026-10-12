import type {
  CreateDeliveryInput,
  NotificationDeliveryRecord,
  NotificationDeliveryStore,
} from '../delivery/delivery-store.js';
import type { DeliveryStatus } from '../delivery/delivery-status.js';

/**
 * In-memory delivery store for unit tests (no PostgreSQL).
 */
export class MemoryDeliveryStore implements NotificationDeliveryStore {
  readonly records = new Map<string, NotificationDeliveryRecord>();
  private readonly byIdempotency = new Map<string, string>();

  async insertPending(
    input: CreateDeliveryInput,
  ): Promise<
    | { readonly kind: 'created'; readonly record: NotificationDeliveryRecord }
    | { readonly kind: 'existing'; readonly record: NotificationDeliveryRecord }
  > {
    const existingId = this.byIdempotency.get(input.idempotencyKey);
    if (existingId) {
      const existing = this.records.get(existingId);
      if (!existing) {
        throw new Error('Inconsistent memory delivery store.');
      }
      return { kind: 'existing', record: existing };
    }

    const now = new Date();
    const record: NotificationDeliveryRecord = {
      id: input.id,
      idempotencyKey: input.idempotencyKey,
      notificationType: input.notificationType,
      channel: 'email',
      userId: input.userId,
      recipientEmail: input.recipientEmail,
      status: 'pending',
      attemptCount: 0,
      maxAttempts: input.maxAttempts,
      templateId: input.templateId,
      templateVersion: input.templateVersion,
      variablesJson: input.variablesJson,
      provider: null,
      providerMessageId: null,
      errorCategory: null,
      correlationId: input.correlationId,
      nextAttemptAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.records.set(record.id, record);
    this.byIdempotency.set(record.idempotencyKey, record.id);
    return { kind: 'created', record };
  }

  async getById(id: string): Promise<NotificationDeliveryRecord | null> {
    return this.records.get(id) ?? null;
  }

  async claimForSending(id: string, now: Date): Promise<NotificationDeliveryRecord | null> {
    const current = this.records.get(id);
    if (!current) {
      return null;
    }
    if (current.attemptCount >= current.maxAttempts) {
      return null;
    }
    if (current.status === 'pending') {
      return this.patch(id, {
        status: 'processing',
        attemptCount: current.attemptCount + 1,
        updatedAt: now,
      });
    }
    if (current.status === 'queued') {
      if (current.nextAttemptAt && current.nextAttemptAt > now) {
        return null;
      }
      return this.patch(id, {
        status: 'processing',
        attemptCount: current.attemptCount + 1,
        updatedAt: now,
      });
    }
    return null;
  }

  async markProviderAccepted(
    id: string,
    input: {
      readonly provider: string;
      readonly providerMessageId: string | null;
      readonly updatedAt: Date;
    },
  ): Promise<NotificationDeliveryRecord | null> {
    const current = this.records.get(id);
    if (!current || current.status !== 'processing') {
      return null;
    }
    return this.patch(id, {
      status: 'provider_accepted',
      provider: input.provider,
      providerMessageId: input.providerMessageId,
      errorCategory: null,
      nextAttemptAt: null,
      updatedAt: input.updatedAt,
    });
  }

  async markQueuedForRetry(
    id: string,
    input: {
      readonly errorCategory: string;
      readonly nextAttemptAt: Date;
      readonly updatedAt: Date;
    },
  ): Promise<NotificationDeliveryRecord | null> {
    const current = this.records.get(id);
    if (!current || current.status !== 'processing') {
      return null;
    }
    return this.patch(id, {
      status: 'queued',
      errorCategory: input.errorCategory,
      nextAttemptAt: input.nextAttemptAt,
      updatedAt: input.updatedAt,
    });
  }

  async markFailed(
    id: string,
    input: {
      readonly errorCategory: string;
      readonly exhausted: boolean;
      readonly updatedAt: Date;
    },
  ): Promise<NotificationDeliveryRecord | null> {
    const current = this.records.get(id);
    if (!current) {
      return null;
    }
    return this.patch(id, {
      status: (input.exhausted ? 'exhausted' : 'failed') as DeliveryStatus,
      errorCategory: input.errorCategory,
      nextAttemptAt: null,
      updatedAt: input.updatedAt,
    });
  }

  private patch(
    id: string,
    patch: Partial<NotificationDeliveryRecord>,
  ): NotificationDeliveryRecord {
    const current = this.records.get(id);
    if (!current) {
      throw new Error('Missing delivery.');
    }
    const next = { ...current, ...patch };
    this.records.set(id, next);
    return next;
  }
}
