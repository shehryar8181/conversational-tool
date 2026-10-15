import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';

import {
  createPaddleSdkTransactionProvider,
  createUnavailablePaddleTransactionProvider,
  isCheckoutPlanId,
} from '@project/billing';

import { ApiError } from '../../errors/api-error.js';
import {
  createAuthenticatedRateLimitPreHandler,
  createInMemoryRateLimiter,
} from '../../lib/in-memory-rate-limit.js';
import { requireAuthenticated } from '../../lib/require-auth.js';
import { createCheckoutService } from './checkout-service.js';
import { createCustomerPortalService } from './customer-portal-service.js';
import { createSubscriptionLifecycleService } from './subscription-lifecycle-service.js';

const checkoutCreateBodySchema = z
  .object({
    planId: z.string().min(1).max(64),
  })
  .strict();

const checkoutRateLimit = createAuthenticatedRateLimitPreHandler(
  createInMemoryRateLimiter({ windowMs: 60_000, max: 20 }),
  'billing-checkout',
);

const portalRateLimit = createAuthenticatedRateLimitPreHandler(
  createInMemoryRateLimiter({ windowMs: 60_000, max: 10 }),
  'billing-portal',
);

const webhookRateLimit = createInMemoryRateLimiter({ windowMs: 60_000, max: 120 });

type RawBodyRequest = FastifyRequest & { rawBody?: string };

function resolveProvider(app: FastifyInstance) {
  if (app.appContext.paddleTransactionProvider) {
    return app.appContext.paddleTransactionProvider;
  }
  const billing = app.appContext.config.paddleBilling;
  if (billing.checkoutEnabled && billing.apiKey) {
    return createPaddleSdkTransactionProvider({
      apiKey: billing.apiKey,
      environment: billing.environment,
    });
  }
  return createUnavailablePaddleTransactionProvider();
}

/**
 * M59/M60 Paddle Billing routes: checkout, subscription state, portal, signed webhooks.
 */
export async function registerBillingRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/billing/checkout/config',
    {
      schema: {
        tags: ['billing'],
        summary: 'Public checkout configuration for the signed-in account portal',
      },
      preHandler: [requireAuthenticated, checkoutRateLimit],
    },
    async (request) => {
      const identity = request.authIdentity;
      if (!identity) {
        throw new ApiError('UNAUTHENTICATED');
      }
      const service = createCheckoutService({
        db: app.appContext.database.db,
        config: app.appContext.config.paddleBilling,
        provider: resolveProvider(app),
        logger: app.appContext.logger,
      });
      return { data: service.publicConfig() };
    },
  );

  app.get(
    '/billing/subscription',
    {
      schema: {
        tags: ['billing'],
        summary: 'Verified subscription billing state for the signed-in account',
      },
      preHandler: [requireAuthenticated, checkoutRateLimit],
    },
    async (request) => {
      const identity = request.authIdentity;
      if (!identity) {
        throw new ApiError('UNAUTHENTICATED');
      }
      const lifecycle = createSubscriptionLifecycleService({
        db: app.appContext.database.db,
        config: app.appContext.config.paddleBilling,
        logger: app.appContext.logger,
      });
      return { data: await lifecycle.getBillingStateForUser(identity.userId) };
    },
  );

  app.post(
    '/billing/portal-session',
    {
      schema: {
        tags: ['billing'],
        summary: 'Create a fresh Paddle customer portal session for this account',
      },
      preHandler: [requireAuthenticated, portalRateLimit],
    },
    async (request) => {
      const identity = request.authIdentity;
      if (!identity) {
        throw new ApiError('UNAUTHENTICATED');
      }
      const portal = createCustomerPortalService({
        db: app.appContext.database.db,
        config: app.appContext.config.paddleBilling,
        logger: app.appContext.logger,
        createPortalSession: app.appContext.createPaddlePortalSession,
      });
      const result = await portal.createPortalSessionForUser(identity.userId);
      return { data: result };
    },
  );

  app.post(
    '/billing/checkout/transactions',
    {
      schema: {
        tags: ['billing'],
        summary: 'Create a server-controlled Paddle checkout transaction',
      },
      preHandler: [requireAuthenticated, checkoutRateLimit],
    },
    async (request) => {
      const identity = request.authIdentity;
      if (!identity) {
        throw new ApiError('UNAUTHENTICATED');
      }

      const parsed = checkoutCreateBodySchema.safeParse(request.body);
      if (!parsed.success) {
        throw new ApiError('VALIDATION_ERROR', 'Invalid checkout request.', {
          details: parsed.error.issues.map((issue) => ({
            path: issue.path.join('.') || 'body',
            message: issue.message,
          })),
        });
      }

      if (!isCheckoutPlanId(parsed.data.planId)) {
        throw new ApiError('VALIDATION_ERROR', 'Unknown checkout plan.', {
          details: [{ path: 'planId', message: 'Plan is not in the server allowlist.' }],
        });
      }

      const raw = request.body as Record<string, unknown> | null;
      if (raw && typeof raw === 'object') {
        for (const forbidden of [
          'priceId',
          'amount',
          'currency',
          'quantity',
          'redirectUrl',
          'userId',
          'customerId',
        ]) {
          if (forbidden in raw) {
            throw new ApiError('VALIDATION_ERROR', 'Unsupported checkout field.', {
              details: [{ path: forbidden, message: 'Field is not accepted.' }],
            });
          }
        }
      }

      const service = createCheckoutService({
        db: app.appContext.database.db,
        config: app.appContext.config.paddleBilling,
        provider: resolveProvider(app),
        logger: app.appContext.logger,
      });

      const result = await service.createCheckoutTransaction({
        userId: identity.userId,
        planId: parsed.data.planId,
      });

      return {
        data: {
          checkoutAttemptId: result.checkoutAttemptId,
          transactionId: result.transactionId,
          reused: result.reused,
        },
      };
    },
  );

  app.get(
    '/billing/checkout/attempts/:attemptId',
    {
      schema: {
        tags: ['billing'],
        summary: 'Get checkout attempt status for the signed-in owner',
      },
      preHandler: [requireAuthenticated, checkoutRateLimit],
    },
    async (request) => {
      const identity = request.authIdentity;
      if (!identity) {
        throw new ApiError('UNAUTHENTICATED');
      }
      const params = z.object({ attemptId: z.string().uuid() }).safeParse(request.params);
      if (!params.success) {
        throw new ApiError('VALIDATION_ERROR', 'Invalid attempt id.');
      }

      const service = createCheckoutService({
        db: app.appContext.database.db,
        config: app.appContext.config.paddleBilling,
        provider: resolveProvider(app),
        logger: app.appContext.logger,
      });

      const attempt = await service.getAttemptForUser(identity.userId, params.data.attemptId);
      return { data: attempt };
    },
  );

  await app.register(async (webhookScope) => {
    webhookScope.removeContentTypeParser('application/json');
    webhookScope.addContentTypeParser(
      'application/json',
      { parseAs: 'string' },
      (request, body, done) => {
        const raw = typeof body === 'string' ? body : Buffer.from(body as Buffer).toString('utf8');
        (request as RawBodyRequest).rawBody = raw;
        try {
          const parsed = JSON.parse(raw) as unknown;
          done(null, parsed);
        } catch (error) {
          done(error as Error, undefined);
        }
      },
    );

    webhookScope.post(
      '/billing/webhooks/paddle',
      {
        schema: {
          tags: ['billing'],
          summary: 'Paddle Billing webhook receiver (signed)',
        },
      },
      async (request, reply) => {
        const limited = webhookRateLimit.check(request.ip ?? 'unknown');
        if (!limited.allowed) {
          throw new ApiError('RATE_LIMITED');
        }

        const rawBody = (request as RawBodyRequest).rawBody;
        if (typeof rawBody !== 'string' || rawBody.length === 0) {
          throw new ApiError('BAD_REQUEST', 'Raw webhook body is required.');
        }

        const signatureHeader = request.headers['paddle-signature'];
        const signature =
          typeof signatureHeader === 'string'
            ? signatureHeader
            : Array.isArray(signatureHeader)
              ? signatureHeader[0]
              : undefined;

        const lifecycle = createSubscriptionLifecycleService({
          db: webhookScope.appContext.database.db,
          config: webhookScope.appContext.config.paddleBilling,
          logger: webhookScope.appContext.logger,
        });

        try {
          const result = await lifecycle.processWebhook({
            rawBody,
            signatureHeader: signature,
          });
          const statusCode = result.processingStatus === 'pending' ? 503 : 200;
          return reply.status(statusCode).send({
            data: {
              received: true,
              duplicate: result.duplicate,
              processingStatus: result.processingStatus,
            },
          });
        } catch (error) {
          if (error instanceof ApiError && error.code === 'FORBIDDEN') {
            throw error;
          }
          if (error instanceof ApiError) {
            throw error;
          }
          throw new ApiError('INTERNAL_ERROR', 'Webhook processing failed.', { cause: error });
        }
      },
    );
  });
}
