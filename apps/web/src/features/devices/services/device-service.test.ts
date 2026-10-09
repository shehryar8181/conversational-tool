import { describe, expect, it, vi } from 'vitest';

import { createDeviceService } from './device-service';

const device = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Laptop',
  platform: 'WINDOWS' as const,
  appVersion: '1.0.0',
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  lastSeenAt: null,
  revokedAt: null,
  status: 'ACTIVE' as const,
};

describe('device service', () => {
  it('lists, renames, and revokes devices', async () => {
    const client = {
      get: vi.fn(async () => ({ data: { devices: [device] } })),
      patch: vi.fn(async () => ({ data: { ...device, name: 'Desk' } })),
      post: vi.fn(async () => ({
        data: { ...device, status: 'REVOKED', revokedAt: new Date().toISOString() },
      })),
      delete: vi.fn(),
      request: vi.fn(),
    };
    const service = createDeviceService(client as never);
    await expect(service.list()).resolves.toHaveLength(1);
    await expect(service.rename(device.id, 'Desk')).resolves.toMatchObject({ name: 'Desk' });
    await expect(service.revoke(device.id)).resolves.toMatchObject({ status: 'REVOKED' });
    expect(client.patch).toHaveBeenCalledWith(
      `/devices/${device.id}`,
      { name: 'Desk' },
      expect.any(Object),
    );
    expect(client.post).toHaveBeenCalledWith(
      `/devices/${device.id}/revoke`,
      undefined,
      expect.any(Object),
    );
  });
});
