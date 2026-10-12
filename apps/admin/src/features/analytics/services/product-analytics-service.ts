import { z } from 'zod';

import { apiClient, type ApiClient } from '../../../lib/api/api-client';

export const PRODUCT_ANALYTICS_PRESETS = ['24h', '7d', '30d', 'custom'] as const;
export type ProductAnalyticsPreset = (typeof PRODUCT_ANALYTICS_PRESETS)[number];

const namedCountSchema = z.object({
  eventName: z.string().optional(),
  surface: z.string().optional(),
  feature: z.string().optional(),
  count: z.number().int().nonnegative(),
});

const reportSchema = z.object({
  data: z.object({
    from: z.string(),
    to: z.string(),
    interval: z.string(),
    definitions: z.record(z.string(), z.string()),
    summary: z.object({
      eventCount: z.number().int().nonnegative(),
      activeUsers: z.number().int().nonnegative(),
      byEventName: z.array(
        z.object({
          eventName: z.string(),
          count: z.number().int().nonnegative(),
        }),
      ),
      bySurface: z
        .array(
          z.object({
            surface: z.string(),
            count: z.number().int().nonnegative(),
          }),
        )
        .nullable(),
      byFeature: z
        .array(
          z.object({
            feature: z.string(),
            count: z.number().int().nonnegative(),
          }),
        )
        .nullable(),
      daily: z.array(
        z.object({
          day: z.string(),
          eventCount: z.number().int().nonnegative(),
          activeUsers: z.number().int().nonnegative(),
        }),
      ),
      cohortSuppressed: z.boolean(),
    }),
  }),
});

export type ProductAnalyticsReport = z.infer<typeof reportSchema>['data'];

export interface ProductAnalyticsQuery {
  readonly preset: ProductAnalyticsPreset;
  readonly from?: string;
  readonly to?: string;
}

function buildQuery(input: ProductAnalyticsQuery): string {
  const params = new URLSearchParams();
  params.set('preset', input.preset);
  if (input.preset === 'custom') {
    if (input.from) params.set('from', input.from);
    if (input.to) params.set('to', input.to);
  }
  return params.toString();
}

export function createProductAnalyticsAdminService(client: ApiClient = apiClient) {
  return {
    async getSummary(
      query: ProductAnalyticsQuery,
      signal?: AbortSignal,
    ): Promise<ProductAnalyticsReport> {
      const payload = await client.get<unknown>(
        `/admin/product-analytics/summary?${buildQuery(query)}`,
        { signal },
      );
      return reportSchema.parse(payload).data;
    },
  };
}

export const productAnalyticsAdminService = createProductAnalyticsAdminService();

export { namedCountSchema };
