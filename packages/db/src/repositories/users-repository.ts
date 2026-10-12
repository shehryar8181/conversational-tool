import { and, asc, count, desc, eq, ilike, isNull, or, type SQL } from 'drizzle-orm';

import type { AppDatabase } from '../client/connection.js';
import type { TransactionClient } from '../client/transaction.js';
import { DatabaseError, mapDatabaseError } from '../errors/database-error.js';
import { createId } from '../lib/identifiers.js';
import { normalizeEmail } from '../lib/email-normalize.js';
import { utcNow } from '../lib/timestamps.js';
import { users, type UserRow } from '../schema/users.js';

type DbExecutor = AppDatabase | TransactionClient;

export type AdminUserListSort = 'createdAt_desc' | 'createdAt_asc' | 'email_asc';

export interface ListUsersForAdminInput {
  readonly query?: string;
  readonly status?: 'ACTIVE' | 'DISABLED';
  readonly sort?: AdminUserListSort;
  readonly limit: number;
  readonly offset: number;
}

export interface ListUsersForAdminResult {
  readonly users: readonly UserRow[];
  readonly total: number;
}

export interface CreateUserInput {
  email: string;
  displayName?: string | null;
  avatarUrl?: string | null;
  status?: 'ACTIVE' | 'DISABLED';
  id?: string;
}

export interface UpdateUserInput {
  displayName?: string | null;
  avatarUrl?: string | null;
  status?: 'ACTIVE' | 'DISABLED';
}

/** Profile fields customers may change through account APIs. */
export interface UpdateUserProfileInput {
  displayName?: string | null;
  avatarUrl?: string | null;
}

export class UsersRepository {
  constructor(private readonly db: DbExecutor) {}

  async create(input: CreateUserInput): Promise<UserRow> {
    const now = utcNow();
    const email = normalizeEmail(input.email);

    try {
      const [row] = await this.db
        .insert(users)
        .values({
          id: input.id ?? createId(),
          email,
          displayName: input.displayName ?? null,
          avatarUrl: input.avatarUrl ?? null,
          emailVerified: false,
          status: input.status ?? 'ACTIVE',
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
        })
        .returning();

      if (!row) {
        throw new DatabaseError('UNKNOWN', 'Failed to create user.');
      }
      return row;
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async findActiveById(id: string): Promise<UserRow | null> {
    const [row] = await this.db
      .select()
      .from(users)
      .where(and(eq(users.id, id), isNull(users.deletedAt)))
      .limit(1);
    return row ?? null;
  }

  /** Includes soft-deleted rows — used by deletion purge workers. */
  async findById(id: string): Promise<UserRow | null> {
    const [row] = await this.db.select().from(users).where(eq(users.id, id)).limit(1);
    return row ?? null;
  }

  /**
   * Soft-delete + disable for account deletion freeze (M50).
   * Idempotent when already soft-deleted.
   */
  async softDeleteAndDisable(id: string): Promise<UserRow> {
    const now = utcNow();
    const [row] = await this.db
      .update(users)
      .set({
        status: 'DISABLED',
        deletedAt: now,
        updatedAt: now,
      })
      .where(and(eq(users.id, id), isNull(users.deletedAt)))
      .returning();
    if (row) {
      return row;
    }
    const existing = await this.findById(id);
    if (!existing) {
      throw new DatabaseError('NOT_FOUND', 'User not found.');
    }
    return existing;
  }

  async findActiveByEmail(email: string): Promise<UserRow | null> {
    const normalized = normalizeEmail(email);
    const [row] = await this.db
      .select()
      .from(users)
      .where(and(eq(users.email, normalized), isNull(users.deletedAt)))
      .limit(1);
    return row ?? null;
  }

  async update(id: string, input: UpdateUserInput): Promise<UserRow> {
    const existing = await this.findActiveById(id);
    if (!existing) {
      throw new DatabaseError('NOT_FOUND', 'User not found.');
    }

    try {
      const [row] = await this.db
        .update(users)
        .set({
          displayName: input.displayName === undefined ? existing.displayName : input.displayName,
          avatarUrl: input.avatarUrl === undefined ? existing.avatarUrl : input.avatarUrl,
          status: input.status ?? existing.status,
          updatedAt: utcNow(),
        })
        .where(and(eq(users.id, id), isNull(users.deletedAt)))
        .returning();

      if (!row) {
        throw new DatabaseError('NOT_FOUND', 'User not found.');
      }
      return row;
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  /**
   * Update only customer-editable profile fields. Never touches status, email, or deletion.
   */
  async updateProfile(id: string, input: UpdateUserProfileInput): Promise<UserRow> {
    const existing = await this.findActiveById(id);
    if (!existing) {
      throw new DatabaseError('NOT_FOUND', 'User not found.');
    }
    if (existing.status !== 'ACTIVE') {
      throw new DatabaseError('NOT_FOUND', 'User not found.');
    }

    try {
      const [row] = await this.db
        .update(users)
        .set({
          displayName: input.displayName === undefined ? existing.displayName : input.displayName,
          avatarUrl: input.avatarUrl === undefined ? existing.avatarUrl : input.avatarUrl,
          updatedAt: utcNow(),
        })
        .where(and(eq(users.id, id), isNull(users.deletedAt), eq(users.status, 'ACTIVE')))
        .returning();

      if (!row) {
        throw new DatabaseError('NOT_FOUND', 'User not found.');
      }
      return row;
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async softDelete(id: string): Promise<UserRow> {
    const existing = await this.findActiveById(id);
    if (!existing) {
      throw new DatabaseError('NOT_FOUND', 'User not found.');
    }

    const now = utcNow();
    const [row] = await this.db
      .update(users)
      .set({
        deletedAt: now,
        updatedAt: now,
      })
      .where(and(eq(users.id, id), isNull(users.deletedAt)))
      .returning();

    if (!row) {
      throw new DatabaseError('NOT_FOUND', 'User not found.');
    }
    return row;
  }

  /**
   * Admin directory: non-deleted accounts only. Never returns secrets.
   */
  async listForAdmin(input: ListUsersForAdminInput): Promise<ListUsersForAdminResult> {
    const conditions: SQL[] = [isNull(users.deletedAt)];
    if (input.status) {
      conditions.push(eq(users.status, input.status));
    }
    const trimmedQuery = input.query?.trim();
    if (trimmedQuery) {
      const pattern = `%${escapeIlikePattern(trimmedQuery.slice(0, 160))}%`;
      conditions.push(
        or(ilike(users.email, pattern), ilike(users.displayName, pattern)) as SQL,
      );
    }
    const whereClause = and(...conditions);
    const orderBy =
      input.sort === 'createdAt_asc'
        ? asc(users.createdAt)
        : input.sort === 'email_asc'
          ? asc(users.email)
          : desc(users.createdAt);

    try {
      const [totalRow] = await this.db
        .select({ value: count() })
        .from(users)
        .where(whereClause);
      const rows = await this.db
        .select()
        .from(users)
        .where(whereClause)
        .orderBy(orderBy)
        .limit(input.limit)
        .offset(input.offset);
      return {
        users: rows,
        total: Number(totalRow?.value ?? 0),
      };
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  /**
   * Optimistic status update. Rejects when expectedStatus does not match.
   */
  async updateStatus(
    id: string,
    status: 'ACTIVE' | 'DISABLED',
    expectedStatus: 'ACTIVE' | 'DISABLED',
  ): Promise<UserRow> {
    const existing = await this.findActiveById(id);
    if (!existing) {
      throw new DatabaseError('NOT_FOUND', 'User not found.');
    }
    if (existing.status !== expectedStatus) {
      const error = new Error('User status revision conflict.');
      error.name = 'UserStatusConflictError';
      throw error;
    }
    if (existing.status === status) {
      return existing;
    }

    try {
      const [row] = await this.db
        .update(users)
        .set({
          status,
          updatedAt: utcNow(),
        })
        .where(
          and(eq(users.id, id), isNull(users.deletedAt), eq(users.status, expectedStatus)),
        )
        .returning();

      if (!row) {
        const error = new Error('User status revision conflict.');
        error.name = 'UserStatusConflictError';
        throw error;
      }
      return row;
    } catch (error) {
      if (error instanceof Error && error.name === 'UserStatusConflictError') {
        throw error;
      }
      throw mapDatabaseError(error);
    }
  }
}

function escapeIlikePattern(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_');
}
