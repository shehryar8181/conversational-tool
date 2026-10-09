import { sql } from 'drizzle-orm';

import type { AppDatabase } from '../client/connection.js';
import { DatabaseError, mapDatabaseError } from '../errors/database-error.js';
import { normalizeEmail } from '../lib/email-normalize.js';
import { AdminAuditRepository } from '../repositories/admin-audit-repository.js';
import { AdminUsersRepository } from '../repositories/admin-users-repository.js';
import { UsersRepository } from '../repositories/users-repository.js';
import type { AdminAuditLogRow } from '../schema/admin-audit-logs.js';
import type { AdminUserRow } from '../schema/admin-users.js';

/** Stable advisory lock key for initial admin bootstrap serialization. */
const BOOTSTRAP_LOCK_KEY = 9_104_201_001;

export type BootstrapEnvironment = 'development' | 'test' | 'production' | string;

export interface BootstrapInitialAdminInput {
  email: string;
  confirm: boolean;
  environment: BootstrapEnvironment;
  /** Development/test only: allow unverified emails when email delivery is unavailable. */
  allowUnverified?: boolean;
  requestId?: string | null;
}

export interface BootstrapInitialAdminResult {
  adminUser: AdminUserRow;
  auditLog: AdminAuditLogRow;
  userId: string;
  email: string;
  usedUnverifiedOverride: boolean;
}

export class BootstrapError extends Error {
  constructor(
    message: string,
    readonly code:
      | 'CONFIRMATION_REQUIRED'
      | 'USER_NOT_FOUND'
      | 'USER_INELIGIBLE'
      | 'EMAIL_UNVERIFIED'
      | 'ALREADY_BOOTSTRAPPED'
      | 'PRODUCTION_OVERRIDE_FORBIDDEN'
      | 'OVERRIDE_REQUIRES_NON_PRODUCTION',
  ) {
    super(message);
    this.name = 'BootstrapError';
  }
}

/**
 * Grant the first SUPER_ADMIN to an eligible existing user.
 * Uses a transaction-scoped advisory lock so concurrent attempts cannot both succeed.
 * Grant + audit commit atomically.
 */
export async function bootstrapInitialAdmin(
  db: AppDatabase,
  input: BootstrapInitialAdminInput,
): Promise<BootstrapInitialAdminResult> {
  if (!input.confirm) {
    throw new BootstrapError(
      'Bootstrap requires explicit confirmation (--confirm).',
      'CONFIRMATION_REQUIRED',
    );
  }

  const allowUnverified = Boolean(input.allowUnverified);
  if (allowUnverified && input.environment === 'production') {
    throw new BootstrapError(
      'The unverified-email bootstrap override cannot run in production.',
      'PRODUCTION_OVERRIDE_FORBIDDEN',
    );
  }

  const email = normalizeEmail(input.email);

  // Use the transaction directly so BootstrapError is not wrapped as TRANSACTION_FAILURE.
  try {
    return await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(${BOOTSTRAP_LOCK_KEY})`);

      const adminUsersRepo = new AdminUsersRepository(tx);
      const existingCount = await adminUsersRepo.countAll();
      if (existingCount > 0) {
        throw new BootstrapError(
          'Initial admin bootstrap has already been completed.',
          'ALREADY_BOOTSTRAPPED',
        );
      }

      const usersRepo = new UsersRepository(tx);
      const user = await usersRepo.findActiveByEmail(email);
      if (!user) {
        throw new BootstrapError('No eligible user found for that email.', 'USER_NOT_FOUND');
      }
      if (user.status !== 'ACTIVE') {
        throw new BootstrapError(
          'User account is not eligible for admin bootstrap.',
          'USER_INELIGIBLE',
        );
      }

      let usedUnverifiedOverride = false;
      if (!user.emailVerified) {
        if (allowUnverified && input.environment !== 'production') {
          usedUnverifiedOverride = true;
        } else {
          throw new BootstrapError(
            'User email must be verified before production-style admin bootstrap.',
            'EMAIL_UNVERIFIED',
          );
        }
      }

      const adminUser = await adminUsersRepo.create({
        userId: user.id,
        role: 'SUPER_ADMIN',
        status: 'ACTIVE',
        createdByUserId: null,
      });

      const audit = new AdminAuditRepository(tx);
      const auditLog = await audit.insert({
        action: 'admin.bootstrap.completed',
        targetType: 'admin_user',
        actorUserId: null,
        targetId: adminUser.id,
        requestId: input.requestId ?? null,
        metadata: {
          actor: 'system.bootstrap',
          role: 'SUPER_ADMIN',
          targetUserId: user.id,
          usedUnverifiedOverride,
          environment: input.environment,
        },
      });

      return {
        adminUser,
        auditLog,
        userId: user.id,
        email: user.email,
        usedUnverifiedOverride,
      };
    });
  } catch (error) {
    if (isBootstrapError(error) || error instanceof DatabaseError) {
      throw error;
    }
    throw new DatabaseError(
      'TRANSACTION_FAILURE',
      'Database transaction failed.',
      mapDatabaseError(error),
    );
  }
}

export function isBootstrapError(error: unknown): error is BootstrapError {
  return error instanceof BootstrapError;
}

export function isDatabaseBootstrapFailure(error: unknown): boolean {
  return error instanceof DatabaseError;
}
