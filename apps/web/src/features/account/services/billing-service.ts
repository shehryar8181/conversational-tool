import { z } from 'zod';

import { apiClient, type ApiClient } from '../../../lib/api/api-client';

interface Envelope<T> {
  data: T;
}

const planOptionSchema = z.object({
  planId: z.string(),
  label: z.string(),
  description: z.string(),
  available: z.boolean(),
});

const checkoutConfigSchema = z.object({
  available: z.boolean(),
  unavailableReason: z.string().nullable(),
  environment: z.enum(['sandbox', 'production']),
  clientToken: z.string().nullable(),
  plans: z.array(planOptionSchema),
});

const createTransactionSchema = z.object({
  checkoutAttemptId: z.string().uuid(),
  transactionId: z.string().min(1),
  reused: z.boolean(),
});

const attemptStatusSchema = z.object({
  id: z.string().uuid(),
  planId: z.string(),
  status: z.string(),
  paddleTransactionId: z.string().nullable(),
  failureCode: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const subscriptionSummarySchema = z.object({
  id: z.string().uuid(),
  planId: z.string(),
  status: z.string(),
  paddleSubscriptionId: z.string().optional(),
  nextBilledAt: z.string().nullable().optional(),
  currentPeriodEndsAt: z.string().nullable().optional(),
  scheduledChangeAction: z.string().nullable().optional(),
  scheduledChangeEffectiveAt: z.string().nullable().optional(),
  canceledAt: z.string().nullable().optional(),
  pausedAt: z.string().nullable().optional(),
  updatedAt: z.string().optional(),
});

const billingStateSchema = z.object({
  hasSubscription: z.boolean(),
  effectivePlanId: z.string().nullable(),
  entitlementPolicyKey: z.string(),
  entitlementSource: z.string(),
  subscription: subscriptionSummarySchema.nullable(),
  subscriptions: z.array(
    z.object({
      id: z.string().uuid(),
      planId: z.string(),
      status: z.string(),
      scheduledChangeAction: z.string().nullable(),
      scheduledChangeEffectiveAt: z.string().nullable(),
    }),
  ),
});

const portalSessionSchema = z.object({
  portalUrl: z.string().url(),
});

export type CheckoutConfig = z.infer<typeof checkoutConfigSchema>;
export type CheckoutAttemptStatus = z.infer<typeof attemptStatusSchema>;
export type BillingState = z.infer<typeof billingStateSchema>;

export function createBillingService(client: ApiClient = apiClient) {
  return {
    async getCheckoutConfig(signal?: AbortSignal): Promise<CheckoutConfig> {
      const response = await client.get<Envelope<unknown>>('/billing/checkout/config', { signal });
      return checkoutConfigSchema.parse(response.data);
    },

    async getBillingState(signal?: AbortSignal): Promise<BillingState> {
      const response = await client.get<Envelope<unknown>>('/billing/subscription', { signal });
      return billingStateSchema.parse(response.data);
    },

    async createPortalSession(signal?: AbortSignal): Promise<{ portalUrl: string }> {
      const response = await client.post<Envelope<unknown>>('/billing/portal-session', {}, { signal });
      return portalSessionSchema.parse(response.data);
    },

    async createCheckoutTransaction(
      planId: string,
      signal?: AbortSignal,
    ): Promise<z.infer<typeof createTransactionSchema>> {
      const response = await client.post<Envelope<unknown>>(
        '/billing/checkout/transactions',
        { planId },
        { signal },
      );
      return createTransactionSchema.parse(response.data);
    },

    async getCheckoutAttempt(
      attemptId: string,
      signal?: AbortSignal,
    ): Promise<CheckoutAttemptStatus> {
      const response = await client.get<Envelope<unknown>>(
        `/billing/checkout/attempts/${attemptId}`,
        { signal },
      );
      return attemptStatusSchema.parse(response.data);
    },
  };
}

export const billingService = createBillingService();
