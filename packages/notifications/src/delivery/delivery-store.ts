import type { NotificationType } from '../catalog/notification-types.js';
import type { DeliveryStatus } from './delivery-status.js';

export interface NotificationDeliveryRecord {
  readonly id: string;
  readonly idempotencyKey: string;
  readonly notificationType: NotificationType;
  readonly channel: 'email';
  readonly userId: string | null;
  readonly recipientEmail: string;
  readonly status: DeliveryStatus;
  readonly attemptCount: number;
  readonly maxAttempts: number;
  readonly templateId: string;
  readonly templateVersion: string;
  /** Sensitive: may contain action URLs with tokens — never log. */
  readonly variablesJson: string;
  readonly provider: string | null;
  readonly providerMessageId: string | null;
  readonly errorCategory: string | null;
  readonly correlationId: string | null;
  readonly nextAttemptAt: Date | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface CreateDeliveryInput {
  readonly id: string;
  readonly idempotencyKey: string;
  readonly notificationType: NotificationType;
  readonly userId: string | null;
  readonly recipientEmail: string;
  readonly templateId: string;
  readonly templateVersion: string;
  readonly variablesJson: string;
  readonly maxAttempts: number;
  readonly correlationId: string | null;
}

export interface NotificationDeliveryStore {
  insertPending(input: CreateDeliveryInput): Promise<
    | { readonly kind: 'created'; readonly record: NotificationDeliveryRecord }
    | { readonly kind: 'existing'; readonly record: NotificationDeliveryRecord }
  >;

  getById(id: string): Promise<NotificationDeliveryRecord | null>;

  /**
   * Atomically claim a delivery for sending when status is pending/queued
   * and attempt budget remains.
   */
  claimForSending(id: string, now: Date): Promise<NotificationDeliveryRecord | null>;

  markProviderAccepted(
    id: string,
    input: {
      readonly provider: string;
      readonly providerMessageId: string | null;
      readonly updatedAt: Date;
    },
  ): Promise<NotificationDeliveryRecord | null>;

  markQueuedForRetry(
    id: string,
    input: {
      readonly errorCategory: string;
      readonly nextAttemptAt: Date;
      readonly updatedAt: Date;
    },
  ): Promise<NotificationDeliveryRecord | null>;

  markFailed(
    id: string,
    input: {
      readonly errorCategory: string;
      readonly exhausted: boolean;
      readonly updatedAt: Date;
    },
  ): Promise<NotificationDeliveryRecord | null>;
}
