import { eq } from 'drizzle-orm';

import type { AppDatabase } from '../client/connection.js';
import type { TransactionClient } from '../client/transaction.js';
import { DatabaseError, mapDatabaseError } from '../errors/database-error.js';
import { createId } from '../lib/identifiers.js';
import { utcNow } from '../lib/timestamps.js';
import { adminUsers, type AdminUserRow } from '../schema/admin-users.js';

type DbExecutor = AppDatabase | TransactionClient;

export type AdminRole = 'SUPER_ADMIN' | 'ADMIN' | 'SUPPORT' | 'ANALYST';
export type AdminStatus = 'ACTIVE' | 'SUSPENDED';

export interface CreateAdminUserInput {
  userId: string;
  role: AdminRole;
  status?: AdminStatus;
  createdByUserId?: string | null;
  id?: string;
}

export interface UpdateAdminUserStatusInput {
  status: AdminStatus;
}

export class AdminUsersRepository {
  constructor(private readonly db: DbExecutor) {}

  async create(input: CreateAdminUserInput): Promise<AdminUserRow> {
    const now = utcNow();
    try {
      const [row] = await this.db
        .insert(adminUsers)
        .values({
          id: input.id ?? createId(),
          userId: input.userId,
          role: input.role,
          status: input.status ?? 'ACTIVE',
          createdAt: now,
          updatedAt: now,
          createdByUserId: input.createdByUserId ?? null,
        })
        .returning();

      if (!row) {
        throw new DatabaseError('UNKNOWN', 'Failed to create admin grant.');
      }
      return row;
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async findByUserId(userId: string): Promise<AdminUserRow | null> {
    const [row] = await this.db
      .select()
      .from(adminUsers)
      .where(eq(adminUsers.userId, userId))
      .limit(1);
    return row ?? null;
  }

  async findById(id: string): Promise<AdminUserRow | null> {
    const [row] = await this.db.select().from(adminUsers).where(eq(adminUsers.id, id)).limit(1);
    return row ?? null;
  }

  async countAll(): Promise<number> {
    const rows = await this.db.select({ id: adminUsers.id }).from(adminUsers);
    return rows.length;
  }

  async updateStatus(id: string, input: UpdateAdminUserStatusInput): Promise<AdminUserRow> {
    try {
      const [row] = await this.db
        .update(adminUsers)
        .set({
          status: input.status,
          updatedAt: utcNow(),
        })
        .where(eq(adminUsers.id, id))
        .returning();

      if (!row) {
        throw new DatabaseError('NOT_FOUND', 'Admin grant not found.');
      }
      return row;
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }
}
