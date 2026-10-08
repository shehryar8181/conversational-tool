import { and, eq, isNull } from 'drizzle-orm';

import type { AppDatabase } from '../client/connection.js';
import type { TransactionClient } from '../client/transaction.js';
import { DatabaseError, mapDatabaseError } from '../errors/database-error.js';
import { createId } from '../lib/identifiers.js';
import { normalizeEmail } from '../lib/email-normalize.js';
import { utcNow } from '../lib/timestamps.js';
import { users, type UserRow } from '../schema/users.js';

type DbExecutor = AppDatabase | TransactionClient;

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
}
