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
  environment: z.literal('sandbox'),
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

export type CheckoutConfig = z.infer<typeof checkoutConfigSchema>;
export type CheckoutAttemptStatus = z.infer<typeof attemptStatusSchema>;

export function createBillingService(client: ApiClient = apiClient) {
  return {
    async getCheckoutConfig(signal?: AbortSignal): Promise<CheckoutConfig> {
      const response = await client.get<Envelope<unknown>>('/billing/checkout/config', { signal });
      return checkoutConfigSchema.parse(response.data);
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
