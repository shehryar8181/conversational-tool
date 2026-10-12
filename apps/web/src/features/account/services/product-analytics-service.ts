import { z } from 'zod';

import { apiClient, type ApiClient } from '../../../lib/api/api-client';

interface Envelope<T> {
  data: T;
}

const consentSchema = z.object({
  enabled: z.boolean(),
});

export type ProductAnalyticsConsent = z.infer<typeof consentSchema>;

export function createProductAnalyticsService(client: ApiClient = apiClient) {
  return {
    async getConsent(signal?: AbortSignal): Promise<ProductAnalyticsConsent> {
      const response = await client.get<Envelope<unknown>>('/me/privacy/analytics', { signal });
      return consentSchema.parse(response.data);
    },

    async setConsent(
      enabled: boolean,
      signal?: AbortSignal,
    ): Promise<ProductAnalyticsConsent> {
      const response = await client.patch<Envelope<unknown>>(
        '/me/privacy/analytics',
        { enabled },
        { signal },
      );
      return consentSchema.parse(response.data);
    },
  };
}

export const productAnalyticsService = createProductAnalyticsService();
