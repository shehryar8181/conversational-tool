import { z } from 'zod';

import { apiClient, type ApiClient } from '../../../lib/api/api-client';
import type { Device } from '../types/device';

const deviceSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  platform: z.enum(['WINDOWS', 'MACOS', 'LINUX']),
  appVersion: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  lastSeenAt: z.string().nullable(),
  revokedAt: z.string().nullable(),
  status: z.enum(['ACTIVE', 'REVOKED']),
});

export function createDeviceService(client: ApiClient = apiClient) {
  return {
    async list(signal?: AbortSignal): Promise<Device[]> {
      const response = await client.get<{ data: { devices: unknown } }>('/devices', { signal });
      return z.array(deviceSchema).parse(response.data.devices);
    },

    async rename(deviceId: string, name: string, signal?: AbortSignal): Promise<Device> {
      const response = await client.patch<{ data: unknown }>(
        `/devices/${deviceId}`,
        { name },
        { signal },
      );
      return deviceSchema.parse(response.data);
    },

    async revoke(deviceId: string, signal?: AbortSignal): Promise<Device> {
      const response = await client.post<{ data: unknown }>(
        `/devices/${deviceId}/revoke`,
        undefined,
        { signal },
      );
      return deviceSchema.parse(response.data);
    },
  };
}

export const deviceService = createDeviceService();
