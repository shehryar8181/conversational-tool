import { and, desc, eq, gt } from 'drizzle-orm';

import {
  assessCommercialMatrixFromDisk,
  isCheckoutPlanId,
  listCheckoutPlanOptions,
  type PaddleTransactionProvider,
} from '@project/billing';
import type { PaddleBillingConfig } from '@project/config';
import {
  createId,
  paddleCheckoutAttempts,
  utcNow,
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

    // Live checkout cannot rely on env flags alone — commercial matrix must be approved.
    if (deps.config.environment === 'production') {
      const commercial = assessCommercialMatrixFromDisk();
      if (!commercial.productionBillingApproved) {
        deps.logger.warn('billing.checkout.commercial_matrix_blocked', {
          assessmentStatus: commercial.status,
        });
        throw new ApiError(
          'DEPENDENCY_UNAVAILABLE',
          'Live checkout is blocked until an approved commercial plan/entitlement matrix is in place.',
        );
      }
      if (
        !deps.config.liveCheckoutAuthorized ||
        !deps.config.productionBillingApprovedAttestation
      ) {
        throw new ApiError(
          'DEPENDENCY_UNAVAILABLE',
          'Live checkout activation gates are not satisfied.',
        );
      }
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

  return {
    publicConfig,
    getAttemptForUser,
    createCheckoutTransaction,
  };
}

export type CheckoutService = ReturnType<typeof createCheckoutService>;
