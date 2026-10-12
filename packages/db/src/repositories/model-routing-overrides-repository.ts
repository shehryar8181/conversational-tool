import { eq } from 'drizzle-orm';

import type { AppDatabase } from '../client/connection.js';
import type { TransactionClient } from '../client/transaction.js';
import { withTransaction } from '../client/transaction.js';
import { DatabaseError, mapDatabaseError } from '../errors/database-error.js';
import { utcNow } from '../lib/timestamps.js';
import {
  modelRoutingOverrides,
  type ModelRoutingOverrideRow,
} from '../schema/model-routing-overrides.js';

type DbExecutor = AppDatabase | TransactionClient;

export class RoutingRevisionConflictError extends Error {
  constructor() {
    super('Routing policy revision conflict.');
    this.name = 'RoutingRevisionConflictError';
  }
}

export interface UpsertModelRoutingOverrideInput {
  readonly operation: string;
  readonly primaryModelId: string;
  readonly fallbackModelIds: readonly string[];
  readonly allowFallback: boolean;
  readonly actorUserId: string;
  /** Optimistic concurrency: expected current revision, or 0 when creating. */
  readonly expectedRevision: number;
}

export class ModelRoutingOverridesRepository {
  constructor(private readonly db: DbExecutor) {}

  async listAll(): Promise<readonly ModelRoutingOverrideRow[]> {
    try {
      return await this.db.select().from(modelRoutingOverrides);
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async findByOperation(operation: string): Promise<ModelRoutingOverrideRow | null> {
    try {
      const rows = await this.db
        .select()
        .from(modelRoutingOverrides)
        .where(eq(modelRoutingOverrides.operation, operation))
        .limit(1);
      return rows[0] ?? null;
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  /**
   * Atomically upsert a routing override with revision bump.
   * Rejects when expectedRevision does not match the current row (or 0 for insert).
   */
  async upsertOverride(input: UpsertModelRoutingOverrideInput): Promise<ModelRoutingOverrideRow> {
    try {
      return await withTransaction(this.db as AppDatabase, async (tx) => {
        const existingRows = await tx
          .select()
          .from(modelRoutingOverrides)
          .where(eq(modelRoutingOverrides.operation, input.operation))
          .limit(1);
        const existing = existingRows[0] ?? null;
        const currentRevision = existing?.revision ?? 0;
        if (currentRevision !== input.expectedRevision) {
          throw new RoutingRevisionConflictError();
        }

        const nextRevision = currentRevision + 1;
        const now = utcNow();
        const values = {
          operation: input.operation,
          primaryModelId: input.primaryModelId,
          fallbackModelIds: [...input.fallbackModelIds],
          allowFallback: input.allowFallback,
          revision: nextRevision,
          updatedAt: now,
          updatedByUserId: input.actorUserId,
        };

        if (existing) {
          const [updated] = await tx
            .update(modelRoutingOverrides)
            .set(values)
            .where(eq(modelRoutingOverrides.operation, input.operation))
            .returning();
          return updated!;
        }

        const [inserted] = await tx.insert(modelRoutingOverrides).values(values).returning();
        return inserted!;
      });
    } catch (error) {
      if (isRoutingRevisionConflict(error)) {
        throw new RoutingRevisionConflictError();
      }
      throw mapDatabaseError(error);
    }
  }

  async deleteOverride(operation: string): Promise<boolean> {
    try {
      const deleted = await this.db
        .delete(modelRoutingOverrides)
        .where(eq(modelRoutingOverrides.operation, operation))
        .returning({ operation: modelRoutingOverrides.operation });
      return deleted.length > 0;
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }
}

function isRoutingRevisionConflict(error: unknown): boolean {
  let current: unknown = error;
  const seen = new Set<unknown>();
  while (current && typeof current === 'object' && !seen.has(current)) {
    seen.add(current);
    if (
      current instanceof RoutingRevisionConflictError ||
      (current instanceof Error && current.name === 'RoutingRevisionConflictError')
    ) {
      return true;
    }
    if (current instanceof DatabaseError) {
      current = current.cause;
      continue;
    }
    current = 'cause' in current ? (current as { cause?: unknown }).cause : undefined;
  }
  return false;
}
