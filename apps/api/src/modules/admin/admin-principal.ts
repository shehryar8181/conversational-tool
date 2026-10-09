import type { AdminPermission } from './permissions.js';
import type { AdminRole } from '@project/db';

/**
 * Trusted administrative identity attached after server-side authorization.
 * Never includes passwords, session tokens, or secrets.
 */
export interface AdminPrincipal {
  userId: string;
  adminUserId: string;
  email: string;
  displayName: string | null;
  role: AdminRole;
  status: 'ACTIVE';
  permissions: readonly AdminPermission[];
  requestId: string;
  sessionId: string;
}
