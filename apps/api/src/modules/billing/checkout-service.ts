import { and, desc, eq, gt } from 'drizzle-orm';

import {
  isCheckoutPlanId,
  listCheckoutPlanOptions,
  verifyPaddleWebhookEvent,
  type PaddleTransactionProvider,
} from '@project/billing';
import type { PaddleBillingConfig } from '@project/config';
import {
  createId,
  paddleCheckoutAttempts,
  paddleWebhookEvents,
  utcNow,
  withTransaction,
  type AppDatabase,
} from '@project/db';
import type { Logger } from '@project/telemetry';

import { ApiError } from '../../errors/api-error.js';

const REUSE_WINDOW_MS = 30 * 60 * 1000;

export interface CheckoutServiceDeps {
  readonly db: AppDatabase;
  readonly config: PaddleBillingConfig;
  readonly provider: PaddleTransactionProvider;
  readonly logger: Logger;
}

export function createCheckoutService(deps: CheckoutServiceDeps) {
  function publicConfig() {
    return {
      available: deps.config.checkoutEnabled,
      unavailableReason: deps.config.unavailableReason,
      environment: deps.config.environment,
      clientToken: deps.config.checkoutEnabled ? deps.config.clientToken : null,
      plans: listCheckoutPlanOptions(deps.config.priceIds, deps.config.checkoutEnabled),
    };
  }

  async function getAttemptForUser(userId: string, attemptId: string) {
    const [row] = await deps.db
      .select({
        id: paddleCheckoutAttempts.id,
        planId: paddleCheckoutAttempts.planId,
        status: paddleCheckoutAttempts.status,
        paddleTransactionId: paddleCheckoutAttempts.paddleTransactionId,
        failureCode: paddleCheckoutAttempts.failureCode,
        createdAt: paddleCheckoutAttempts.createdAt,
        updatedAt: paddleCheckoutAttempts.updatedAt,
      })
      .from(paddleCheckoutAttempts)
      .where(
        and(eq(paddleCheckoutAttempts.id, attemptId), eq(paddleCheckoutAttempts.userId, userId)),
      )
      .limit(1);

    if (!row) {
      throw new ApiError('NOT_FOUND', 'Checkout attempt not found.');
    }

    return {
      id: row.id,
      planId: row.planId,
      status: row.status,
      paddleTransactionId: row.paddleTransactionId,
      failureCode: row.failureCode,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async function createCheckoutTransaction(input: {
    readonly userId: string;
    readonly planId: string;
  }) {
    if (!deps.config.checkoutEnabled) {
      throw new ApiError(
        'DEPENDENCY_UNAVAILABLE',
        deps.config.unavailableReason ?? 'Paddle checkout is not available.',
      );
    }

    if (!isCheckoutPlanId(input.planId)) {
      throw new ApiError('VALIDATION_ERROR', 'Unknown checkout plan.', {
        details: [{ path: 'planId', message: 'Plan is not in the server allowlist.' }],
      });
    }

    const priceId = deps.config.priceIds[input.planId];
    if (!priceId) {
      throw new ApiError('DEPENDENCY_UNAVAILABLE', 'Checkout plan is not configured.');
    }

    const now = utcNow();
    const reuseAfter = new Date(now.getTime() - REUSE_WINDOW_MS);

    const [reusable] = await deps.db
      .select()
      .from(paddleCheckoutAttempts)
      .where(
        and(
          eq(paddleCheckoutAttempts.userId, input.userId),
          eq(paddleCheckoutAttempts.planId, input.planId),
          eq(paddleCheckoutAttempts.status, 'provider_created'),
          gt(paddleCheckoutAttempts.createdAt, reuseAfter),
        ),
      )
      .orderBy(desc(paddleCheckoutAttempts.createdAt))
      .limit(1);

    if (reusable?.paddleTransactionId) {
      deps.logger.info('billing.checkout.reuse_open_transaction', {
        checkoutAttemptId: reusable.id,
        planId: input.planId,
      });
      return {
        checkoutAttemptId: reusable.id,
        transactionId: reusable.paddleTransactionId,
        reused: true as const,
      };
    }

    const [pending] = await deps.db
      .select({ id: paddleCheckoutAttempts.id })
      .from(paddleCheckoutAttempts)
      .where(
        and(
          eq(paddleCheckoutAttempts.userId, input.userId),
          eq(paddleCheckoutAttempts.planId, input.planId),
          eq(paddleCheckoutAttempts.status, 'pending_provider'),
          gt(paddleCheckoutAttempts.createdAt, reuseAfter),
        ),
      )
      .limit(1);

    if (pending) {
      throw new ApiError(
        'CONFLICT',
        'A checkout request is already in progress. Wait a moment and try again.',
      );
    }

    const attemptId = createId();
    await deps.db.insert(paddleCheckoutAttempts).values({
      id: attemptId,
      userId: input.userId,
      planId: input.planId,
      paddlePriceId: priceId,
      paddleTransactionId: null,
      status: 'pending_provider',
      failureCode: null,
      createdAt: now,
      updatedAt: now,
    });

    const outcome = await deps.provider.createCheckoutTransaction({
      priceId,
      checkoutAttemptId: attemptId,
    });

    if (outcome.kind === 'created') {
      try {
        await deps.db
          .update(paddleCheckoutAttempts)
          .set({
            paddleTransactionId: outcome.transactionId,
            status: 'provider_created',
            failureCode: null,
            updatedAt: utcNow(),
          })
          .where(eq(paddleCheckoutAttempts.id, attemptId));
      } catch (error) {
        deps.logger.error('billing.checkout.persist_after_provider_failed', {
          checkoutAttemptId: attemptId,
          code: 'persist_failed',
        });
        throw new ApiError(
          'INTERNAL_ERROR',
          'Checkout was started with the provider but could not be recorded locally. Do not retry immediately.',
          { cause: error, expose: true },
        );
      }

      deps.logger.info('billing.checkout.transaction_created', {
        checkoutAttemptId: attemptId,
        planId: input.planId,
      });

      return {
        checkoutAttemptId: attemptId,
        transactionId: outcome.transactionId,
        reused: false as const,
      };
    }

    if (outcome.kind === 'uncertain') {
      await deps.db
        .update(paddleCheckoutAttempts)
        .set({
          status: 'provider_uncertain',
          failureCode: outcome.code,
          updatedAt: utcNow(),
        })
        .where(eq(paddleCheckoutAttempts.id, attemptId));

      deps.logger.warn('billing.checkout.provider_uncertain', {
        checkoutAttemptId: attemptId,
        code: outcome.code,
      });

      throw new ApiError(
        'DEPENDENCY_UNAVAILABLE',
        'Checkout creation timed out before confirmation. Do not retry immediately; check status shortly.',
      );
    }

    await deps.db
      .update(paddleCheckoutAttempts)
      .set({
        status: 'failed',
        failureCode: outcome.code,
        updatedAt: utcNow(),
      })
      .where(eq(paddleCheckoutAttempts.id, attemptId));

    deps.logger.warn('billing.checkout.provider_rejected', {
      checkoutAttemptId: attemptId,
      code: outcome.code,
    });

    throw new ApiError(
      'DEPENDENCY_UNAVAILABLE',
      'Unable to start checkout with the payment provider.',
    );
  }

  async function processWebhook(input: {
    readonly rawBody: string;
    readonly signatureHeader: string | undefined;
  }) {
    if (!deps.config.webhookSecret) {
      throw new ApiError('DEPENDENCY_UNAVAILABLE', 'Paddle webhooks are not configured.');
    }
    if (!input.signatureHeader?.trim()) {
      throw new ApiError('BAD_REQUEST', 'Missing Paddle-Signature header.');
    }

    let verified;
    try {
      verified = await verifyPaddleWebhookEvent({
        rawBody: input.rawBody,
        signatureHeader: input.signatureHeader,
        webhookSecret: deps.config.webhookSecret,
      });
    } catch {
      throw new ApiError('FORBIDDEN', 'Invalid webhook signature.');
    }

    return withTransaction(deps.db, async (tx) => {
      const [existing] = await tx
        .select({
          id: paddleWebhookEvents.id,
          processingStatus: paddleWebhookEvents.processingStatus,
        })
        .from(paddleWebhookEvents)
        .where(eq(paddleWebhookEvents.paddleEventId, verified.eventId))
        .limit(1);

      if (existing?.processingStatus === 'processed' || existing?.processingStatus === 'ignored') {
        deps.logger.info('billing.webhook.duplicate', {
          eventType: verified.eventType,
          processingStatus: existing.processingStatus,
        });
        return { duplicate: true as const, processingStatus: existing.processingStatus };
      }

      const eventRowId = existing?.id ?? createId();
      const now = utcNow();

      if (!verified.supported) {
        if (existing) {
          await tx
            .update(paddleWebhookEvents)
            .set({ processingStatus: 'ignored', processedAt: now })
            .where(eq(paddleWebhookEvents.id, existing.id));
        } else {
          await tx.insert(paddleWebhookEvents).values({
            id: eventRowId,
            paddleEventId: verified.eventId,
            eventType: verified.eventType,
            paddleTransactionId: verified.paddleTransactionId,
            checkoutAttemptId: null,
            processingStatus: 'ignored',
            processedAt: now,
            createdAt: now,
          });
        }
        deps.logger.info('billing.webhook.ignored_unsupported', {
          eventType: verified.eventType,
        });
        return { duplicate: Boolean(existing), processingStatus: 'ignored' as const };
      }

      if (!verified.paddleTransactionId) {
        throw new ApiError('BAD_REQUEST', 'Webhook missing transaction id.');
      }

      const [attempt] = await tx
        .select()
        .from(paddleCheckoutAttempts)
        .where(eq(paddleCheckoutAttempts.paddleTransactionId, verified.paddleTransactionId))
        .limit(1);

      if (!attempt) {
        // Local record may not be visible yet — ask Paddle to retry (do not claim processed).
        deps.logger.warn('billing.webhook.unmatched_transaction', {
          eventType: verified.eventType,
        });
        throw new ApiError(
          'DEPENDENCY_UNAVAILABLE',
          'No local checkout attempt for transaction yet.',
        );
      }

      if (verified.checkoutAttemptId && verified.checkoutAttemptId !== attempt.id) {
        deps.logger.warn('billing.webhook.correlation_mismatch', {
          eventType: verified.eventType,
        });
        throw new ApiError('FORBIDDEN', 'Checkout correlation mismatch.');
      }

      if (existing) {
        await tx
          .update(paddleWebhookEvents)
          .set({
            processingStatus: 'processed',
            processedAt: now,
            checkoutAttemptId: attempt.id,
            paddleTransactionId: verified.paddleTransactionId,
          })
          .where(eq(paddleWebhookEvents.id, existing.id));
      } else {
        await tx.insert(paddleWebhookEvents).values({
          id: eventRowId,
          paddleEventId: verified.eventId,
          eventType: verified.eventType,
          paddleTransactionId: verified.paddleTransactionId,
          checkoutAttemptId: attempt.id,
          processingStatus: 'processed',
          processedAt: now,
          createdAt: now,
        });
      }

      await tx
        .update(paddleCheckoutAttempts)
        .set({
          status: 'completed',
          failureCode: null,
          updatedAt: now,
        })
        .where(eq(paddleCheckoutAttempts.id, attempt.id));

      // M59: record verified completion only. Entitlement / subscription sync is M60.
      deps.logger.info('billing.webhook.transaction_completed', {
        checkoutAttemptId: attempt.id,
        eventType: verified.eventType,
      });

      return { duplicate: Boolean(existing), processingStatus: 'processed' as const };
    });
  }

  return {
    publicConfig,
    getAttemptForUser,
    createCheckoutTransaction,
    processWebhook,
  };
}

export type CheckoutService = ReturnType<typeof createCheckoutService>;
