/** ADMIN domain boundary: administrative operations, audits, platform controls. */
export const ADMIN_MODULE = 'admin' as const;

export { registerAdminRoutes } from './admin-routes.js';
export { registerAdminAuditRoutes } from './admin-audit-routes.js';
export {
  ADMIN_PERMISSIONS,
  permissionsForRole,
  roleHasPermission,
  type AdminPermission,
} from './permissions.js';
export type { AdminPrincipal } from './admin-principal.js';
export { AdminAuditService } from './admin-audit-service.js';
export { requireAdminPermission, requireAdminPrincipal } from './require-admin.js';
export { toAdminMeResponse, type AdminMeResponse } from './admin-me-service.js';
