import { createHash, randomUUID } from 'node:crypto';

import type { EmailConfig } from '@project/config';

import {
  getNotificationDefinition,
  isNotificationType,
  type NotificationType,
} from '../catalog/notification-types.js';
import type { NotificationDeliveryStore } from '../delivery/delivery-store.js';
import { isTerminalDeliveryStatus } from '../delivery/delivery-status.js';
import { NotificationError, isNotificationError } from '../errors/notification-error.js';
import { assertSafeHeaderValue } from '../security/escape.js';
import { renderAuthEmailTemplate } from '../templates/auth-templates.js';
import type { EmailTransport } from '../transport/email-transport.js';

export interface DispatchNotificationInput {
  readonly type: NotificationType;
  readonly recipientEmail: string;
  readonly userId?: string | null;
  readonly variables: {
    readonly actionUrl: string;
    readonly recipientDisplayName?: string;
  };
  /** When omitted, a unique key is generated (each call is a distinct event). */
  readonly idempotencyKey?: string;
  readonly correlationId?: string;
}

export type DispatchNotificationResult =
  | {
      readonly status: 'provider_accepted';
      readonly deliveryId: string;
      readonly providerMessageId: string | null;
      readonly duplicate: boolean;
    }
  | {
      readonly status: 'queued';
      readonly deliveryId: string;
      readonly duplicate: boolean;
    };

export interface NotificationServiceDeps {
  readonly store: NotificationDeliveryStore;
  readonly transport: EmailTransport;
  readonly config: EmailConfig;
  /** Enqueue durable retry; payload must be deliveryId only (no tokens). */
  readonly enqueueDelivery?: (deliveryId: string) => Promise<void>;
  readonly now?: () => Date;
  readonly createId?: () => string;
}

function hashForIdempotency(parts: string[]): string {
  return createHash('sha256').update(parts.join('|')).digest('hex').slice(0, 64);
}

export class NotificationService {
  private readonly store: NotificationDeliveryStore;
  private readonly transport: EmailTransport;
  private readonly config: EmailConfig;
  private readonly enqueueDelivery?: (deliveryId: string) => Promise<void>;
  private readonly now: () => Date;
  private readonly createId: () => string;

  constructor(deps: NotificationServiceDeps) {
    this.store = deps.store;
    this.transport = deps.transport;
    this.config = deps.config;
    this.enqueueDelivery = deps.enqueueDelivery;
    this.now = deps.now ?? (() => new Date());
    this.createId = deps.createId ?? (() => randomUUID());
  }

  async dispatch(input: DispatchNotificationInput): Promise<DispatchNotificationResult> {
    if (!isNotificationType(input.type)) {
      throw new NotificationError('UNKNOWN_TYPE', 'Unknown notification type.', {
        retryable: false,
      });
    }

    const definition = getNotificationDefinition(input.type);
    // Essential transactional/security messages cannot be preference-suppressed.
    if (definition.preferencePolicy !== 'essential_cannot_suppress') {
      throw new NotificationError('CONFIGURATION', 'Unsupported preference policy.', {
        retryable: false,
      });
    }

    let recipientEmail: string;
    try {
      recipientEmail = assertSafeHeaderValue(input.recipientEmail, 'recipientEmail');
    } catch {
      throw new NotificationError('HEADER_INJECTION', 'Recipient email is invalid.', {
        retryable: false,
      });
    }

    const rendered = renderAuthEmailTemplate({
      type: input.type,
      variables: input.variables,
      allowedLinkOrigins: this.config.allowedLinkOrigins,
    });

    const idempotencyKey =
      input.idempotencyKey?.trim() ||
      hashForIdempotency([
        input.type,
        recipientEmail.toLowerCase(),
        rendered.variables.actionUrl,
        this.createId(),
      ]);

    const deliveryId = this.createId();
    const inserted = await this.store.insertPending({
      id: deliveryId,
      idempotencyKey,
      notificationType: input.type,
      userId: input.userId ?? null,
      recipientEmail,
      templateId: rendered.templateId,
      templateVersion: '1',
      variablesJson: JSON.stringify(rendered.variables),
      maxAttempts: this.config.maxAttempts,
      correlationId: input.correlationId ?? null,
    });

    const record = inserted.record;
    if (inserted.kind === 'existing') {
      if (record.status === 'provider_accepted') {
        return {
          status: 'provider_accepted',
          deliveryId: record.id,
          providerMessageId: record.providerMessageId,
          duplicate: true,
        };
      }
      if (isTerminalDeliveryStatus(record.status)) {
        throw new NotificationError(
          'IDEMPOTENCY_CONFLICT',
          'A prior delivery for this idempotency key already ended.',
          { retryable: false },
        );
      }
      // Existing non-terminal: attempt processing again without creating a new row.
      return this.processDelivery(record.id, { duplicate: true });
    }

    return this.processDelivery(record.id, { duplicate: false });
  }

  /**
   * Worker entry: retry delivery using durable store state.
   * Does not re-run the originating account mutation.
   */
  async processDeliveryById(deliveryId: string): Promise<DispatchNotificationResult> {
    return this.processDelivery(deliveryId, { duplicate: false });
  }

  private async processDelivery(
    deliveryId: string,
    meta: { readonly duplicate: boolean },
  ): Promise<DispatchNotificationResult> {
    const now = this.now();
    const claimed = await this.store.claimForSending(deliveryId, now);
    if (!claimed) {
      const current = await this.store.getById(deliveryId);
      if (!current) {
        throw new NotificationError('DELIVERY_NOT_FOUND', 'Delivery record was not found.', {
          retryable: false,
        });
      }
      if (current.status === 'provider_accepted') {
        return {
          status: 'provider_accepted',
          deliveryId: current.id,
          providerMessageId: current.providerMessageId,
          duplicate: true,
        };
      }
      if (current.status === 'exhausted' || current.status === 'failed') {
        throw new NotificationError('INVALID_STATE', 'Delivery is not eligible for sending.', {
          retryable: false,
        });
      }
      // Another worker holds processing, or nextAttemptAt not reached.
      return { status: 'queued', deliveryId: current.id, duplicate: meta.duplicate };
    }

    let variables: { actionUrl: string; recipientDisplayName?: string };
    try {
      variables = JSON.parse(claimed.variablesJson) as {
        actionUrl: string;
        recipientDisplayName?: string;
      };
    } catch {
      await this.store.markFailed(claimed.id, {
        errorCategory: 'invalid_variables',
        exhausted: true,
        updatedAt: this.now(),
      });
      throw new NotificationError('INVALID_VARIABLES', 'Stored template variables are invalid.', {
        retryable: false,
      });
    }

    const rendered = renderAuthEmailTemplate({
      type: claimed.notificationType,
      variables,
      allowedLinkOrigins: this.config.allowedLinkOrigins,
    });

    if (!this.config.fromAddress && this.transport.name !== 'memory') {
      await this.store.markFailed(claimed.id, {
        errorCategory: 'configuration',
        exhausted: true,
        updatedAt: this.now(),
      });
      throw new NotificationError('CONFIGURATION', 'EMAIL_FROM is not configured.', {
        retryable: false,
      });
    }

    try {
      const result = await this.transport.send({
        to: claimed.recipientEmail,
        from: this.config.fromAddress ?? 'noreply@localhost',
        subject: rendered.subject,
        text: rendered.text,
        html: rendered.html,
        correlationId: claimed.correlationId ?? undefined,
      });

      await this.store.markProviderAccepted(claimed.id, {
        provider: result.provider,
        providerMessageId: result.providerMessageId,
        updatedAt: this.now(),
      });

      return {
        status: 'provider_accepted',
        deliveryId: claimed.id,
        providerMessageId: result.providerMessageId,
        duplicate: meta.duplicate,
      };
    } catch (error) {
      const notificationError = isNotificationError(error)
        ? error
        : new NotificationError('PROVIDER_REJECTED', 'Email provider failed.', {
            retryable: false,
            cause: error,
          });

      const attemptsAfter = claimed.attemptCount;
      const exhausted = !notificationError.retryable || attemptsAfter >= claimed.maxAttempts;
      const errorCategory = notificationError.code.toLowerCase();

      if (!exhausted && this.enqueueDelivery) {
        const nextAttemptAt = new Date(this.now().getTime() + this.config.retryBackoffMs);
        await this.store.markQueuedForRetry(claimed.id, {
          errorCategory,
          nextAttemptAt,
          updatedAt: this.now(),
        });
        try {
          await this.enqueueDelivery(claimed.id);
        } catch (enqueueError) {
          // Durable row remains queued for later operator/worker recovery.
          void enqueueError;
        }
        return { status: 'queued', deliveryId: claimed.id, duplicate: meta.duplicate };
      }

      await this.store.markFailed(claimed.id, {
        errorCategory,
        exhausted: true,
        updatedAt: this.now(),
      });
      throw notificationError;
    }
  }
}

export function createNotificationService(deps: NotificationServiceDeps): NotificationService {
  return new NotificationService(deps);
}
