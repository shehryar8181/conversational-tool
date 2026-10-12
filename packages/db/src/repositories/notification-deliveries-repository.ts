import { and, eq, lte, or, sql } from 'drizzle-orm';

import type { AppDatabase } from '../client/connection.js';
import { createId } from '../lib/identifiers.js';
import { notificationDeliveries } from '../schema/notification-deliveries.js';

export type NotificationDeliveryStatus =
  | 'pending'
  | 'processing'
  | 'queued'
  | 'provider_accepted'
  | 'failed'
  | 'exhausted'
  | 'cancelled';

export interface NotificationDeliveryRecord {
  readonly id: string;
  readonly idempotencyKey: string;
  readonly notificationType: string;
  readonly channel: 'email';
  readonly userId: string | null;
  readonly recipientEmail: string;
  readonly status: NotificationDeliveryStatus;
  readonly attemptCount: number;
  readonly maxAttempts: number;
  readonly templateId: string;
  readonly templateVersion: string;
  readonly variablesJson: string;
  readonly provider: string | null;
  readonly providerMessageId: string | null;
  readonly errorCategory: string | null;
  readonly correlationId: string | null;
  readonly nextAttemptAt: Date | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface CreateNotificationDeliveryInput {
  readonly id: string;
  readonly idempotencyKey: string;
  readonly notificationType: string;
  readonly userId: string | null;
  readonly recipientEmail: string;
  readonly templateId: string;
  readonly templateVersion: string;
  readonly variablesJson: string;
  readonly maxAttempts: number;
  readonly correlationId: string | null;
}

function mapRow(row: typeof notificationDeliveries.$inferSelect): NotificationDeliveryRecord {
  return {
    id: row.id,
    idempotencyKey: row.idempotencyKey,
    notificationType: row.notificationType,
    channel: 'email',
    userId: row.userId,
    recipientEmail: row.recipientEmail,
    status: row.status as NotificationDeliveryStatus,
    attemptCount: row.attemptCount,
    maxAttempts: row.maxAttempts,
    templateId: row.templateId,
    templateVersion: row.templateVersion,
    variablesJson: row.variablesJson,
    provider: row.provider,
    providerMessageId: row.providerMessageId,
    errorCategory: row.errorCategory,
    correlationId: row.correlationId,
    nextAttemptAt: row.nextAttemptAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/**
 * Durable outbox for transactional email delivery (M47).
 */
export class NotificationDeliveriesRepository {
  constructor(private readonly db: AppDatabase) {}

  async insertPending(
    input: CreateNotificationDeliveryInput,
  ): Promise<
    | { readonly kind: 'created'; readonly record: NotificationDeliveryRecord }
    | { readonly kind: 'existing'; readonly record: NotificationDeliveryRecord }
  > {
    const now = new Date();
    try {
      const [row] = await this.db
        .insert(notificationDeliveries)
        .values({
          id: input.id || createId(),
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
        })
        .returning();

      if (!row) {
        throw new Error('Failed to insert notification delivery.');
      }
      return { kind: 'created', record: mapRow(row) };
    } catch (error) {
      const code =
        error && typeof error === 'object' && 'code' in error
          ? String((error as { code?: unknown }).code)
          : '';
      if (code !== '23505') {
        throw error;
      }
      const existing = await this.db
        .select()
        .from(notificationDeliveries)
        .where(eq(notificationDeliveries.idempotencyKey, input.idempotencyKey))
        .limit(1);
      const row = existing[0];
      if (!row) {
        throw error;
      }
      return { kind: 'existing', record: mapRow(row) };
    }
  }

  async getById(id: string): Promise<NotificationDeliveryRecord | null> {
    const rows = await this.db
      .select()
      .from(notificationDeliveries)
      .where(eq(notificationDeliveries.id, id))
      .limit(1);
    const row = rows[0];
    return row ? mapRow(row) : null;
  }

  async claimForSending(id: string, now: Date): Promise<NotificationDeliveryRecord | null> {
    const updated = await this.db
      .update(notificationDeliveries)
      .set({
        status: 'processing',
        attemptCount: sql`${notificationDeliveries.attemptCount} + 1`,
        updatedAt: now,
      })
      .where(
        and(
          eq(notificationDeliveries.id, id),
          or(
            eq(notificationDeliveries.status, 'pending'),
            and(
              eq(notificationDeliveries.status, 'queued'),
              or(
                sql`${notificationDeliveries.nextAttemptAt} IS NULL`,
                lte(notificationDeliveries.nextAttemptAt, now),
              ),
            ),
          ),
          sql`${notificationDeliveries.attemptCount} < ${notificationDeliveries.maxAttempts}`,
        ),
      )
      .returning();

    const row = updated[0];
    return row ? mapRow(row) : null;
  }

  async markProviderAccepted(
    id: string,
    input: {
      readonly provider: string;
      readonly providerMessageId: string | null;
      readonly updatedAt: Date;
    },
  ): Promise<NotificationDeliveryRecord | null> {
    const updated = await this.db
      .update(notificationDeliveries)
      .set({
        status: 'provider_accepted',
        provider: input.provider,
        providerMessageId: input.providerMessageId,
        errorCategory: null,
        nextAttemptAt: null,
        updatedAt: input.updatedAt,
      })
      .where(
        and(eq(notificationDeliveries.id, id), eq(notificationDeliveries.status, 'processing')),
      )
      .returning();
    const row = updated[0];
    return row ? mapRow(row) : null;
  }

  async markQueuedForRetry(
    id: string,
    input: {
      readonly errorCategory: string;
      readonly nextAttemptAt: Date;
      readonly updatedAt: Date;
    },
  ): Promise<NotificationDeliveryRecord | null> {
    const updated = await this.db
      .update(notificationDeliveries)
      .set({
        status: 'queued',
        errorCategory: input.errorCategory,
        nextAttemptAt: input.nextAttemptAt,
        updatedAt: input.updatedAt,
      })
      .where(
        and(eq(notificationDeliveries.id, id), eq(notificationDeliveries.status, 'processing')),
      )
      .returning();
    const row = updated[0];
    return row ? mapRow(row) : null;
  }

  async markFailed(
    id: string,
    input: {
      readonly errorCategory: string;
      readonly exhausted: boolean;
      readonly updatedAt: Date;
    },
  ): Promise<NotificationDeliveryRecord | null> {
    const updated = await this.db
      .update(notificationDeliveries)
      .set({
        status: input.exhausted ? 'exhausted' : 'failed',
        errorCategory: input.errorCategory,
        nextAttemptAt: null,
        updatedAt: input.updatedAt,
      })
      .where(eq(notificationDeliveries.id, id))
      .returning();
    const row = updated[0];
    return row ? mapRow(row) : null;
  }
}
