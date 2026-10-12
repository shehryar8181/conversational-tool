import { describe, expect, it } from 'vitest';

import { adminUserListQuerySchema, adminUserStatusBodySchema } from './admin-user-schemas.js';

describe('admin user schemas', () => {
  it('bounds pagination and search length', () => {
    expect(() => adminUserListQuerySchema.parse({ pageSize: 51 })).toThrow();
    expect(() => adminUserListQuerySchema.parse({ page: 0 })).toThrow();
    expect(() =>
      adminUserListQuerySchema.parse({ q: 'x'.repeat(161) }),
    ).toThrow();
    const parsed = adminUserListQuerySchema.parse({
      q: 'alice',
      status: 'ACTIVE',
      page: 2,
      pageSize: 20,
    });
    expect(parsed.page).toBe(2);
    expect(parsed.sort).toBe('createdAt_desc');
  });

  it('requires expectedStatus for mutations', () => {
    expect(() =>
      adminUserStatusBodySchema.parse({ status: 'DISABLED' }),
    ).toThrow();
    expect(
      adminUserStatusBodySchema.parse({
        status: 'DISABLED',
        expectedStatus: 'ACTIVE',
      }),
    ).toEqual({
      status: 'DISABLED',
      expectedStatus: 'ACTIVE',
      revokeSessions: true,
    });
  });
});
