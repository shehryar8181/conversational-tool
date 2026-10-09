import { apiClient, type ApiClient } from '../../../lib/api/api-client';
import { accountProfileSchema } from '../schemas/account-schemas';
import type { AccountProfile, UpdateAccountProfileInput } from '../types/account';

interface Envelope<T> {
  data: T;
}

export function createAccountService(client: ApiClient = apiClient) {
  return {
    async getProfile(signal?: AbortSignal): Promise<AccountProfile> {
      const response = await client.get<Envelope<unknown>>('/me', { signal });
      return accountProfileSchema.parse(response.data);
    },

    async updateProfile(
      input: UpdateAccountProfileInput,
      signal?: AbortSignal,
    ): Promise<AccountProfile> {
      const response = await client.patch<Envelope<unknown>>('/me', input, { signal });
      return accountProfileSchema.parse(response.data);
    },
  };
}

export const accountService = createAccountService();
