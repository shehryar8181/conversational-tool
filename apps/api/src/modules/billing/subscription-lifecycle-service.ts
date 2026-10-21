import { desc, eq } from 'drizzle-orm';

import {
  DEFAULT_ENTITLEMENT_POLICY,
  PADDLE_ENTITLEMENT_SOURCE,
  PRO_ENTITLEMENT_POLICY_KEY,
  SUBSCRIPTION_PLAN_PRO,
  isProtectedEntitlementSource,
  subscriptionStatusGrantsPaidAccess,
  verifyPaddleWebhookEvent,
  type VerifiedPaddleWebhookEvent,
} from '@project/billing';
import { resolveConfiguredPriceId, type PaddleBillingConfig } from '@project/config';
import {
  EntitlementAssignmentsRepository,
  acquirePaddleWebhookEventLock,
  createId,
  paddleCheckoutAttempts,
  paddleSubscriptions,
  paddleWebhookEvents,
  utcNow,
  withTransaction,
  type AppDatabase,
  type PaddleSubscriptionRow,
  type TransactionClient,
} from '@project/db';
import type { Logger } from '@project/telemetry';

import { ApiError } from '../../errors/api-error.js';

export interface SubscriptionLifecycleDeps {
  readonly db: AppDatabase;
  readonly config: PaddleBillingConfig;
  readonly logger: Logger;
}

function parseOptionalDate(value: string | null | undefined): Date | null {
  if (!value) {
    return null;
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function resolvePlanIdFromPriceId(
  config: PaddleBillingConfig,
  priceId: string | null,
): string | null {
  if (!priceId) {
    return null;
  }
  for (const planId of Object.keys(config.priceIds) as Array<keyof typeof config.priceIds>) {
    if (config.priceIds[planId] === priceId) {
      return planId;
    }
  }
  // Fall back to configured pro mapping when transaction custom path already validated plan.
  if (resolveConfiguredPriceId(config, 'pro') === priceId) {
    return SUBSCRIPTION_PLAN_PRO;
  }
  return null;
}

export function createSubscriptionLifecycleService(deps: SubscriptionLifecycleDeps) {
  async function listSubscriptionsForUser(userId: string): Promise<PaddleSubscriptionRow[]> {
    return deps.db
      .select()
      .from(paddleSubscriptions)
      .where(eq(paddleSubscriptions.userId, userId))
      .orderBy(desc(paddleSubscriptions.updatedAt));
  }

  async function getBillingStateForUser(userId: string) {
    const subscriptions = await listSubscriptionsForUser(userId);
    const granting = subscriptions.filter((row) => subscriptionStatusGrantsPaidAccess(row.status));
    const primary = granting[0] ?? subscriptions[0] ?? null;
    const assignments = new EntitlementAssignmentsRepository(deps.db);
    const assignment = await assignments.findEffectiveForUser(userId);
    return {
      hasSubscription: subscriptions.length > 0,
      effectivePlanId: granting.length > 0 ? SUBSCRIPTION_PLAN_PRO : null,
      entitlementPolicyKey: assignment?.policyKey ?? DEFAULT_ENTITLEMENT_POLICY.key,
      entitlementSource: assignment?.source ?? 'system',
      subscription: primary
        ? {
            id: primary.id,
            planId: primary.planId,
            status: primary.status,
            paddleSubscriptionId: primary.paddleSubscriptionId,
            nextBilledAt: primary.nextBilledAt?.toISOString() ?? null,
            currentPeriodEndsAt: primary.currentPeriodEndsAt?.toISOString() ?? null,
            scheduledChangeAction: primary.scheduledChangeAction,
            scheduledChangeEffectiveAt:
              primary.scheduledChangeEffectiveAt?.toISOString() ?? null,
            canceledAt: primary.canceledAt?.toISOString() ?? null,
            pausedAt: primary.pausedAt?.toISOString() ?? null,
            updatedAt: primary.updatedAt.toISOString(),
          }
        : null,
      subscriptions: subscriptions.map((row) => ({
        id: row.id,
        planId: row.planId,
        status: row.status,
        scheduledChangeAction: row.scheduledChangeAction,
        scheduledChangeEffectiveAt: row.scheduledChangeEffectiveAt?.toISOString() ?? null,
      })),
    };
  }

  async function syncEntitlementsForUser(
    tx: TransactionClient | AppDatabase,
    userId: string,
  ): Promise<void> {
    const rows = await tx
      .select()
      .from(paddleSubscriptions)
      .where(eq(paddleSubscriptions.userId, userId));
    const grantsPaid = rows.some((row) => subscriptionStatusGrantsPaidAccess(row.status));

    const assignments = new EntitlementAssignmentsRepository(tx);
    const existing = await assignments.findEffectiveForUser(userId);
    if (existing && isProtectedEntitlementSource(existing.source)) {
      deps.logger.info('billing.entitlement.preserved_protected_source', {
        source: existing.source,
      });
      return;
    }

    if (grantsPaid) {
      await assignments.upsertAssignment({
        userId,
        policyKey: PRO_ENTITLEMENT_POLICY_KEY,
        source: PADDLE_ENTITLEMENT_SOURCE,
      });
      return;
    }

    if (!existing || existing.source === PADDLE_ENTITLEMENT_SOURCE) {
      await assignments.upsertAssignment({
        userId,
        policyKey: DEFAULT_ENTITLEMENT_POLICY.key,
        source: 'system',
      });
    }
  }

  async function upsertSubscriptionFromEvent(
    tx: TransactionClient,
    input: {
      readonly userId: string;
      readonly planId: string;
      readonly event: VerifiedPaddleWebhookEvent;
      readonly status: string;
    },
  ): Promise<'applied' | 'stale_ignored'> {
    const event = input.event;
    if (!event.paddleSubscriptionId || !event.paddleCustomerId) {
      throw new ApiError('BAD_REQUEST', 'Subscription event missing provider identifiers.');
    }

    const occurredAt = parseOptionalDate(event.occurredAt);
    const [existing] = await tx
      .select()
      .from(paddleSubscriptions)
      .where(eq(paddleSubscriptions.paddleSubscriptionId, event.paddleSubscriptionId))
      .limit(1);

    if (
      existing &&
      occurredAt &&
      existing.lastEventOccurredAt &&
      occurredAt.getTime() < existing.lastEventOccurredAt.getTime()
    ) {
      deps.logger.info('billing.subscription.stale_event_ignored', {
        eventType: event.eventType,
      });
      return 'stale_ignored';
    }

    if (existing && existing.userId !== input.userId) {
      throw new ApiError('FORBIDDEN', 'Subscription is already linked to another account.');
    }

    const now = utcNow();
    const values = {
      userId: input.userId,
      paddleSubscriptionId: event.paddleSubscriptionId,
      paddleCustomerId: event.paddleCustomerId,
      planId: input.planId,
      paddlePriceId: event.paddlePriceId,
      status: input.status,
      nextBilledAt: parseOptionalDate(event.nextBilledAt),
      currentPeriodStartsAt: parseOptionalDate(event.currentPeriodStartsAt),
      currentPeriodEndsAt: parseOptionalDate(event.currentPeriodEndsAt),
      scheduledChangeAction: event.scheduledChangeAction,
      scheduledChangeEffectiveAt: parseOptionalDate(event.scheduledChangeEffectiveAt),
      canceledAt: parseOptionalDate(event.canceledAt),
      pausedAt: parseOptionalDate(event.pausedAt),
      lastEventOccurredAt: occurredAt,
      lastEventId: event.eventId,
      updatedAt: now,
    };

    if (existing) {
      await tx
        .update(paddleSubscriptions)
        .set(values)
        .where(eq(paddleSubscriptions.id, existing.id));
    } else {
      await tx.insert(paddleSubscriptions).values({
        id: createId(),
        ...values,
        createdAt: now,
      });
    }

    await syncEntitlementsForUser(tx, input.userId);
    return 'applied';
  }

  async function resolveUserForSubscriptionEvent(
    tx: TransactionClient,
    event: VerifiedPaddleWebhookEvent,
  ): Promise<{ userId: string; planId: string } | 'pending' | null> {
    if (event.paddleSubscriptionId) {
      const [bySub] = await tx
        .select()
        .from(paddleSubscriptions)
        .where(eq(paddleSubscriptions.paddleSubscriptionId, event.paddleSubscriptionId))
        .limit(1);
      if (bySub) {
        return { userId: bySub.userId, planId: bySub.planId };
      }
    }

    if (event.checkoutAttemptId) {
      const [attempt] = await tx
        .select()
        .from(paddleCheckoutAttempts)
        .where(eq(paddleCheckoutAttempts.id, event.checkoutAttemptId))
        .limit(1);
      if (attempt) {
        return { userId: attempt.userId, planId: attempt.planId };
      }
    }

    if (event.paddleCustomerId) {
      const [byCustomer] = await tx
        .select()
        .from(paddleSubscriptions)
        .where(eq(paddleSubscriptions.paddleCustomerId, event.paddleCustomerId))
        .orderBy(desc(paddleSubscriptions.updatedAt))
        .limit(1);
      if (byCustomer) {
        return { userId: byCustomer.userId, planId: byCustomer.planId };
      }
    }

    // No trusted mapping yet — leave pending for retry after checkout correlation.
    return 'pending';
  }

  async function handleTransactionCompleted(
    tx: TransactionClient,
    event: VerifiedPaddleWebhookEvent,
  ): Promise<'processed' | 'pending'> {
    if (!event.paddleTransactionId) {
      throw new ApiError('BAD_REQUEST', 'Webhook missing transaction id.');
    }

    const [attempt] = await tx
      .select()
      .from(paddleCheckoutAttempts)
      .where(eq(paddleCheckoutAttempts.paddleTransactionId, event.paddleTransactionId))
      .limit(1);

    if (!attempt) {
      throw new ApiError(
        'DEPENDENCY_UNAVAILABLE',
        'No local checkout attempt for transaction yet.',
      );
    }

    if (event.checkoutAttemptId && event.checkoutAttemptId !== attempt.id) {
      throw new ApiError('FORBIDDEN', 'Checkout correlation mismatch.');
    }

    await tx
      .update(paddleCheckoutAttempts)
      .set({
        status: 'completed',
        failureCode: null,
        updatedAt: utcNow(),
      })
      .where(eq(paddleCheckoutAttempts.id, attempt.id));

    if (!event.paddleSubscriptionId || !event.paddleCustomerId) {
      deps.logger.info('billing.transaction.completed_without_subscription', {
        checkoutAttemptId: attempt.id,
      });
      return 'processed';
    }

    const planId =
      resolvePlanIdFromPriceId(deps.config, event.paddlePriceId) ?? attempt.planId;
    if (planId !== SUBSCRIPTION_PLAN_PRO && planId !== attempt.planId) {
      deps.logger.warn('billing.transaction.unmapped_price', {
        checkoutAttemptId: attempt.id,
      });
    }

    await upsertSubscriptionFromEvent(tx, {
      userId: attempt.userId,
      planId: attempt.planId,
      event: {
        ...event,
        subscriptionStatus: event.subscriptionStatus ?? 'active',
      },
      status: 'active',
    });

    return 'processed';
  }

  async function handleSubscriptionEvent(
    tx: TransactionClient,
    event: VerifiedPaddleWebhookEvent,
  ): Promise<'processed' | 'pending' | 'ignored'> {
    if (!event.subscriptionStatus) {
      throw new ApiError('BAD_REQUEST', 'Subscription event missing status.');
    }

    const resolved = await resolveUserForSubscriptionEvent(tx, event);
    if (resolved === 'pending' || resolved === null) {
      return 'pending';
    }

    const pricePlan = resolvePlanIdFromPriceId(deps.config, event.paddlePriceId);
    const planId = pricePlan ?? resolved.planId;
    if (event.paddlePriceId && !pricePlan && planId !== resolved.planId) {
      deps.logger.warn('billing.subscription.unmapped_price', {
        eventType: event.eventType,
      });
    }

    await upsertSubscriptionFromEvent(tx, {
      userId: resolved.userId,
      planId,
      event,
      status: event.subscriptionStatus,
    });
    return 'processed';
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

    let verified: VerifiedPaddleWebhookEvent;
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
      // Claim the provider event before mutating subscription/entitlement state so
      // concurrent duplicate deliveries cannot both apply business transitions.
      await acquirePaddleWebhookEventLock(tx, verified.eventId);

      const [existing] = await tx
        .select()
        .from(paddleWebhookEvents)
        .where(eq(paddleWebhookEvents.paddleEventId, verified.eventId))
        .limit(1);

      if (
        existing?.processingStatus === 'processed' ||
        existing?.processingStatus === 'ignored'
      ) {
        return {
          duplicate: true as const,
          processingStatus: existing.processingStatus as 'processed' | 'ignored',
        };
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
        return { duplicate: Boolean(existing), processingStatus: 'ignored' as const };
      }

      let outcome: 'processed' | 'pending' | 'ignored' = 'processed';

      if (verified.eventType === 'transaction.completed') {
        outcome = await handleTransactionCompleted(tx, verified);
      } else if (verified.eventType.startsWith('subscription.')) {
        outcome = await handleSubscriptionEvent(tx, verified);
      } else {
        outcome = 'ignored';
      }

      if (outcome === 'pending') {
        if (existing) {
          await tx
            .update(paddleWebhookEvents)
            .set({
              processingStatus: 'pending',
              paddleTransactionId: verified.paddleTransactionId,
              processedAt: null,
            })
            .where(eq(paddleWebhookEvents.id, existing.id));
        } else {
          await tx.insert(paddleWebhookEvents).values({
            id: eventRowId,
            paddleEventId: verified.eventId,
            eventType: verified.eventType,
            paddleTransactionId: verified.paddleTransactionId,
            checkoutAttemptId: null,
            processingStatus: 'pending',
            processedAt: null,
            createdAt: now,
          });
        }
        deps.logger.info('billing.webhook.pending_correlation', {
          eventType: verified.eventType,
        });
        // Commit pending row; route returns 503 so Paddle retries.
        return { duplicate: Boolean(existing), processingStatus: 'pending' as const };
      }

      let linkedAttemptId = verified.checkoutAttemptId;
      if (!linkedAttemptId && verified.paddleTransactionId) {
        const [linked] = await tx
          .select({ id: paddleCheckoutAttempts.id })
          .from(paddleCheckoutAttempts)
          .where(
            eq(paddleCheckoutAttempts.paddleTransactionId, verified.paddleTransactionId),
          )
          .limit(1);
        linkedAttemptId = linked?.id ?? null;
      }

      if (existing) {
        await tx
          .update(paddleWebhookEvents)
          .set({
            processingStatus: outcome === 'ignored' ? 'ignored' : 'processed',
            processedAt: now,
            checkoutAttemptId: linkedAttemptId,
            paddleTransactionId: verified.paddleTransactionId,
          })
          .where(eq(paddleWebhookEvents.id, existing.id));
      } else {
        await tx.insert(paddleWebhookEvents).values({
          id: eventRowId,
          paddleEventId: verified.eventId,
          eventType: verified.eventType,
          paddleTransactionId: verified.paddleTransactionId,
          checkoutAttemptId: linkedAttemptId,
          processingStatus: outcome === 'ignored' ? 'ignored' : 'processed',
          processedAt: now,
          createdAt: now,
        });
      }

      deps.logger.info('billing.webhook.lifecycle_processed', {
        eventType: verified.eventType,
        processingStatus: outcome,
      });

      return {
        duplicate: Boolean(existing),
        processingStatus: (outcome === 'ignored' ? 'ignored' : 'processed') as
          | 'processed'
          | 'ignored',
      };
    });
  }

  return {
    getBillingStateForUser,
    listSubscriptionsForUser,
    syncEntitlementsForUser: (userId: string) => syncEntitlementsForUser(deps.db, userId),
    processWebhook,
  };
}

export type SubscriptionLifecycleService = ReturnType<typeof createSubscriptionLifecycleService>;
