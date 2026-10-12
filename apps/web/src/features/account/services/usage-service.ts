import { z } from 'zod';

import { apiClient, type ApiClient } from '../../../lib/api/api-client';

const usageSummarySchema = z.object({
  data: z.object({
    from: z.string(),
    to: z.string(),
    summary: z.object({
      eventCount: z.number(),
      succeededCount: z.number(),
      failedCount: z.number(),
      cancelledCount: z.number(),
      incompleteCount: z.number(),
      eventsWithProviderReportedUsage: z.number(),
      eventsWithoutUsageMetadata: z.number(),
      inputTokensSum: z.number().nullable(),
      outputTokensSum: z.number().nullable(),
      totalTokensSum: z.number().nullable(),
      note: z.string().optional(),
    }),
  }),
});

const entitlementsSchema = z.object({
  data: z.object({
    policyKey: z.string(),
    policyName: z.string(),
    capabilities: z.array(
      z.object({
        capability: z.string(),
        allowed: z.boolean(),
      }),
    ),
    quotas: z.array(
      z.object({
        metric: z.string(),
        window: z.string(),
        limit: z.number().nullable(),
        scope: z.string(),
        capability: z.string().nullable(),
      }),
    ),
  }),
});

export type AccountUsageSummary = z.infer<typeof usageSummarySchema>['data'];
export type AccountEntitlements = z.infer<typeof entitlementsSchema>['data'];

export function createUsagePortalService(client: ApiClient = apiClient) {
  return {
    async getUsageSummary(signal?: AbortSignal): Promise<AccountUsageSummary> {
      const payload = await client.get<unknown>('/me/usage/summary', { signal });
      const parsed = usageSummarySchema.safeParse(payload);
      if (!parsed.success) {
        throw new Error('Invalid usage summary response.');
      }
      return parsed.data.data;
    },

    async getEntitlements(signal?: AbortSignal): Promise<AccountEntitlements> {
      const payload = await client.get<unknown>('/me/entitlements', { signal });
      const parsed = entitlementsSchema.safeParse(payload);
      if (!parsed.success) {
        throw new Error('Invalid entitlements response.');
      }
      return parsed.data.data;
    },
  };
}

export const usagePortalService = createUsagePortalService();
