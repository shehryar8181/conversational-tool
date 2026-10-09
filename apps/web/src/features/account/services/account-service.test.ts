import { describe, expect, it, vi } from 'vitest';

import { createAccountService } from './account-service';

describe('account service', () => {
  it('loads and updates profiles through /me', async () => {
    const profile = {
      id: '11111111-1111-4111-8111-111111111111',
      email: 'ada@example.com',
      displayName: 'Ada',
      avatarUrl: null,
      emailVerified: true,
      createdAt: new Date().toISOString(),
    };
    const client = {
      get: vi.fn(async () => ({ data: profile })),
      patch: vi.fn(async () => ({ data: { ...profile, displayName: 'Augusta' } })),
      post: vi.fn(),
      delete: vi.fn(),
      request: vi.fn(),
    };

    const service = createAccountService(client as never);
    await expect(service.getProfile()).resolves.toMatchObject({ displayName: 'Ada' });
    await expect(service.updateProfile({ displayName: 'Augusta' })).resolves.toMatchObject({
      displayName: 'Augusta',
    });
    expect(client.get).toHaveBeenCalledWith('/me', expect.any(Object));
    expect(client.patch).toHaveBeenCalledWith(
      '/me',
      { displayName: 'Augusta' },
      expect.any(Object),
    );
  });
});
