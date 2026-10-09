import type { AdminPrincipal } from './admin-principal.js';

export interface AdminMeResponse {
  user: {
    id: string;
    email: string;
    displayName: string | null;
  };
  admin: {
    role: AdminPrincipal['role'];
    status: 'ACTIVE';
    permissions: readonly string[];
  };
}

export function toAdminMeResponse(principal: AdminPrincipal): AdminMeResponse {
  return {
    user: {
      id: principal.userId,
      email: principal.email,
      displayName: principal.displayName,
    },
    admin: {
      role: principal.role,
      status: principal.status,
      permissions: [...principal.permissions],
    },
  };
}
