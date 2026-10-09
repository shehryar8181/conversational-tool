import { describe, expect, it } from 'vitest';

import { permissionsForRole, roleHasPermission } from './permissions.js';

describe('admin permissions map', () => {
  it('gives every active role admin:access', () => {
    for (const role of ['SUPER_ADMIN', 'ADMIN', 'SUPPORT', 'ANALYST'] as const) {
      expect(roleHasPermission(role, 'admin:access')).toBe(true);
    }
  });

  it('keeps SUPPORT and ANALYST least-privilege for mutations', () => {
    expect(roleHasPermission('SUPPORT', 'users:manage')).toBe(false);
    expect(roleHasPermission('ANALYST', 'users:manage')).toBe(false);
    expect(roleHasPermission('ANALYST', 'billing:manage')).toBe(false);
    expect(permissionsForRole('SUPER_ADMIN')).toContain('admin-users:manage');
  });
});
