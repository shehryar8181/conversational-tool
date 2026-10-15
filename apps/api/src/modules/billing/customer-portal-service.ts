import { eq } from 'drizzle-orm';
import { Environment, Paddle } from '@paddle/paddle-node-sdk';

import type { PaddleBillingConfig } from '@project/config';
import { paddleSubscriptions, type AppDatabase } from '@project/db';
import type { Logger } from '@project/telemetry';

import { ApiError } from '../../errors/api-error.js';

export interface CustomerPortalServiceDeps {
  readonly db: AppDatabase;
  readonly config: PaddleBillingConfig;
  readonly logger: Logger;
  /** Test override — returns a portal URL without calling Paddle. */
  readonly createPortalSession?: (input: {
    readonly customerId: string;
    readonly subscriptionIds: string[];
  }) => Promise<{ readonly overviewUrl: string }>;
}

/**
 * Creates a fresh Paddle customer-portal session for the authenticated account.
 * Temporary portal URLs must not be logged or cached.
 */
export function createCustomerPortalService(deps: CustomerPortalServiceDeps) {
  async function createPortalSessionForUser(userId: string) {
    // Portal needs a configured API key; it must not require live checkout to be enabled.
    if (!deps.config.apiKey) {
      throw new ApiError(
        'DEPENDENCY_UNAVAILABLE',
        deps.config.unavailableReason ?? 'Paddle billing is not configured.',
      );
    }

    const rows = await deps.db
      .select()
      .from(paddleSubscriptions)
      .where(eq(paddleSubscriptions.userId, userId));

    if (rows.length === 0) {
      throw new ApiError('NOT_FOUND', 'No Paddle subscription is linked to this account.');
    }

    const customerId = rows[0]?.paddleCustomerId;
    if (!customerId) {
      throw new ApiError('NOT_FOUND', 'No Paddle customer is linked to this account.');
    }

    // All rows for this user must share the same customer (account isolation).
    if (rows.some((row) => row.paddleCustomerId !== customerId)) {
      throw new ApiError('CONFLICT', 'Subscription customer mapping is inconsistent.');
    }

    const subscriptionIds = rows.map((row) => row.paddleSubscriptionId);

    try {
      if (deps.createPortalSession) {
        const session = await deps.createPortalSession({
          customerId,
          subscriptionIds,
        });
        return { portalUrl: session.overviewUrl };
      }

      const paddle = new Paddle(deps.config.apiKey, {
        environment:
          deps.config.environment === 'production'
            ? Environment.production
            : Environment.sandbox,
      });
      const session = await paddle.customerPortalSessions.create(customerId, subscriptionIds);
      const portalUrl = session.urls?.general?.overview;
      if (!portalUrl) {
        throw new ApiError('DEPENDENCY_UNAVAILABLE', 'Paddle did not return a portal URL.');
      }
      deps.logger.info('billing.portal.session_created', {
        subscriptionCount: subscriptionIds.length,
      });
      return { portalUrl };
    } catch (error) {
      if (error instanceof ApiError) {
        throw error;
      }
      deps.logger.warn('billing.portal.session_failed', { code: 'provider_rejected' });
      throw new ApiError(
        'DEPENDENCY_UNAVAILABLE',
        'Unable to open the billing management portal.',
        { cause: error },
      );
    }
  }

  return { createPortalSessionForUser };
}

export type CustomerPortalService = ReturnType<typeof createCustomerPortalService>;
