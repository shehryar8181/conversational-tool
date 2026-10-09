import type { FastifyReply, FastifyRequest } from 'fastify';

import { requireAuthSession } from '@project/auth';
import { AdminUsersRepository, UsersRepository } from '@project/db';

import { ApiError } from '../../errors/api-error.js';
import { AdminAuditService } from './admin-audit-service.js';
import type { AdminPrincipal } from './admin-principal.js';
import { permissionsForRole, roleHasPermission, type AdminPermission } from './permissions.js';

async function resolveAdminPrincipal(request: FastifyRequest): Promise<AdminPrincipal> {
  const identity = await requireAuthSession(
    request.server.auth,
    request.server.appContext.database.db,
    request.headers,
  );
  request.authIdentity = identity;

  const db = request.server.appContext.database.db;
  const users = new UsersRepository(db);
  const user = await users.findActiveById(identity.userId);

  if (!user || user.status !== 'ACTIVE') {
    const audit = new AdminAuditService(db);
    await audit
      .recordAccessDenied({
        actorUserId: identity.userId,
        requestId: request.id,
        reason: 'user_inactive_or_missing',
      })
      .catch(() => undefined);
    throw new ApiError('FORBIDDEN', 'You do not have permission to perform this action.');
  }

  const adminUsers = new AdminUsersRepository(db);
  const grant = await adminUsers.findByUserId(identity.userId);

  if (!grant) {
    const audit = new AdminAuditService(db);
    await audit
      .recordAccessDenied({
        actorUserId: identity.userId,
        requestId: request.id,
        reason: 'missing_admin_grant',
      })
      .catch(() => undefined);
    throw new ApiError('FORBIDDEN', 'You do not have permission to perform this action.');
  }

  if (grant.status !== 'ACTIVE') {
    const audit = new AdminAuditService(db);
    await audit
      .recordAccessDenied({
        actorUserId: identity.userId,
        requestId: request.id,
        reason: 'admin_grant_suspended',
        metadata: { adminUserId: grant.id },
      })
      .catch(() => undefined);
    throw new ApiError('FORBIDDEN', 'You do not have permission to perform this action.');
  }

  const permissions = permissionsForRole(grant.role);

  return {
    userId: user.id,
    adminUserId: grant.id,
    email: user.email,
    displayName: user.displayName,
    role: grant.role,
    status: 'ACTIVE',
    permissions,
    requestId: request.id,
    sessionId: identity.sessionId,
  };
}

/**
 * Verify Better Auth session + active admin grant. Attaches adminPrincipal.
 */
export async function requireAdminPrincipal(
  request: FastifyRequest,
  _reply: FastifyReply,
): Promise<void> {
  request.adminPrincipal = await resolveAdminPrincipal(request);
}

/**
 * Require a specific permission after admin principal resolution.
 */
export function requireAdminPermission(permission: AdminPermission) {
  return async function requirePermission(
    request: FastifyRequest,
    _reply: FastifyReply,
  ): Promise<void> {
    if (!request.adminPrincipal) {
      request.adminPrincipal = await resolveAdminPrincipal(request);
    }

    if (!roleHasPermission(request.adminPrincipal.role, permission)) {
      const audit = new AdminAuditService(request.server.appContext.database.db);
      await audit
        .recordAuthorizationFailure({
          actorUserId: request.adminPrincipal.userId,
          requestId: request.id,
          reason: 'insufficient_permission',
          metadata: { permission },
        })
        .catch(() => undefined);
      throw new ApiError('FORBIDDEN', 'You do not have permission to perform this action.');
    }
  };
}
