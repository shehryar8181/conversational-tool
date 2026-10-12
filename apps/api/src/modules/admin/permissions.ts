import type { AdminRole } from '@project/db';

/**
 * Centralized administrative permission identifiers.
 * M9 implements admin:access only; other IDs document future least-privilege boundaries.
 */
export const ADMIN_PERMISSIONS = [
  'admin:access',
  'users:read',
  'users:manage',
  'devices:read',
  'devices:revoke',
  'billing:read',
  'billing:manage',
  'analytics:read',
  'prompts:read',
  'prompts:manage',
  'models:read',
  'models:manage',
  'features:read',
  'features:manage',
  'audit:read',
  'admin-users:manage',
  'support:read',
] as const;

export type AdminPermission = (typeof ADMIN_PERMISSIONS)[number];

const ALL_PERMISSIONS: readonly AdminPermission[] = ADMIN_PERMISSIONS;

/**
 * Deterministic role → permission map.
 * Do not scatter role === "SUPER_ADMIN" checks in route handlers.
 */
const ROLE_PERMISSIONS: Record<AdminRole, readonly AdminPermission[]> = {
  SUPER_ADMIN: ALL_PERMISSIONS,
  ADMIN: [
    'admin:access',
    'users:read',
    'users:manage',
    'devices:read',
    'devices:revoke',
    'billing:read',
    'prompts:read',
    'prompts:manage',
    'models:read',
    'models:manage',
    'features:read',
    'features:manage',
    'audit:read',
    'admin-users:manage',
    'support:read',
  ],
  SUPPORT: ['admin:access', 'users:read', 'devices:read', 'support:read', 'audit:read'],
  ANALYST: [
    'admin:access',
    'analytics:read',
    'users:read',
    'billing:read',
    'models:read',
    'audit:read',
  ],
};

export function permissionsForRole(role: AdminRole): readonly AdminPermission[] {
  return ROLE_PERMISSIONS[role];
}

export function roleHasPermission(role: AdminRole, permission: AdminPermission): boolean {
  return permissionsForRole(role).includes(permission);
}
