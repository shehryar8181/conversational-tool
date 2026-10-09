import { describe, expect, it, vi } from 'vitest';

import { createSessionService } from './session-service';

describe('session service', () => {
  it('lists and revokes sessions without exposing tokens', async () => {
    const session = {
      id: '11111111-1111-4111-8111-111111111111',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
      ipAddress: null,
      userAgent: 'test',
      isCurrent: true,
    };
    const client = {
      get: vi.fn(async () => ({ data: { sessions: [session] } })),
      delete: vi.fn(async () => ({ data: { revoked: true, wasCurrent: true } })),
      post: vi.fn(async () => ({ data: { status: true } })),
      patch: vi.fn(),
      request: vi.fn(),
    };
    const service = createSessionService(client as never);
    const listed = await service.list();
    expect(listed[0]).not.toHaveProperty('token');
    await expect(service.revoke(session.id)).resolves.toEqual({ revoked: true, wasCurrent: true });
    await expect(service.revokeOthers()).resolves.toEqual({ status: true });
    expect(client.delete).toHaveBeenCalledWith(`/me/sessions/${session.id}`, expect.any(Object));
    expect(client.post).toHaveBeenCalledWith(
      '/me/sessions/revoke-others',
      undefined,
      expect.any(Object),
    );
  });
});
