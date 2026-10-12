import { and, count, countDistinct, eq, gte, lt, sql } from 'drizzle-orm';

import type { AppDatabase } from '../client/index.js';
import { mapDatabaseError } from '../errors/database-error.js';
import { utcNow } from '../lib/timestamps.js';
import { productAnalyticsEvents } from '../schema/product-analytics-events.js';
import { users } from '../schema/users.js';

export interface InsertProductAnalyticsEventInput {
  readonly id: string;
  readonly userId: string;
  readonly eventName: string;
  readonly schemaVersion: string;
  readonly surface: string;
  readonly propertiesJson: Record<string, unknown>;
  readonly occurredAt: Date;
}

export interface ProductAnalyticsAggregateFilters {
  readonly from: Date;
  readonly to: Date;
}

export class ProductAnalyticsRepository {
  constructor(private readonly db: AppDatabase) {}

  async isConsentEnabled(userId: string): Promise<boolean> {
    const [row] = await this.db
      .select({ enabled: users.productAnalyticsEnabled })
      .from(users)
      .where(and(eq(users.id, userId), sql`${users.deletedAt} is null`))
      .limit(1);
    return Boolean(row?.enabled);
  }

  async setConsentEnabled(userId: string, enabled: boolean): Promise<boolean> {
    const now = utcNow();
    const [row] = await this.db
      .update(users)
      .set({ productAnalyticsEnabled: enabled, updatedAt: now })
      .where(and(eq(users.id, userId), sql`${users.deletedAt} is null`))
      .returning({ enabled: users.productAnalyticsEnabled });
    if (!row) {
      throw mapDatabaseError(new Error('User not found.'));
    }
    return row.enabled;
  }

  /**
   * Insert events idempotently by primary key.
   * Returns counts of inserted vs already-present rows.
   */
  async insertIdempotentBatch(
    rows: readonly InsertProductAnalyticsEventInput[],
  ): Promise<{ inserted: number; duplicates: number }> {
    if (rows.length === 0) {
      return { inserted: 0, duplicates: 0 };
    }
    const now = utcNow();
    try {
      const result = await this.db
        .insert(productAnalyticsEvents)
        .values(
          rows.map((row) => ({
            id: row.id,
            userId: row.userId,
            eventName: row.eventName,
            schemaVersion: row.schemaVersion,
            surface: row.surface,
            propertiesJson: row.propertiesJson,
            occurredAt: row.occurredAt,
            createdAt: now,
          })),
        )
        .onConflictDoNothing({ target: productAnalyticsEvents.id })
        .returning({ id: productAnalyticsEvents.id });
      const inserted = result.length;
      return { inserted, duplicates: rows.length - inserted };
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async deleteForUser(userId: string): Promise<number> {
    const deleted = await this.db
      .delete(productAnalyticsEvents)
      .where(eq(productAnalyticsEvents.userId, userId))
      .returning({ id: productAnalyticsEvents.id });
    return deleted.length;
  }

  async deleteOlderThan(cutoff: Date): Promise<number> {
    const deleted = await this.db
      .delete(productAnalyticsEvents)
      .where(lt(productAnalyticsEvents.occurredAt, cutoff))
      .returning({ id: productAnalyticsEvents.id });
    return deleted.length;
  }

  /** True when the user already has a feature_used or feature_first_used for this feature. */
  async hasFeatureEvent(userId: string, feature: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: productAnalyticsEvents.id })
      .from(productAnalyticsEvents)
      .where(
        and(
          eq(productAnalyticsEvents.userId, userId),
          sql`${productAnalyticsEvents.eventName} in ('feature_used', 'feature_first_used')`,
          sql`${productAnalyticsEvents.propertiesJson}->>'feature' = ${feature}`,
        ),
      )
      .limit(1);
    return Boolean(row);
  }

  async summarize(filters: ProductAnalyticsAggregateFilters): Promise<{
    readonly eventCount: number;
    readonly activeUsers: number;
    readonly byEventName: readonly { readonly eventName: string; readonly count: number }[];
    readonly bySurface: readonly { readonly surface: string; readonly count: number }[];
    readonly byFeature: readonly { readonly feature: string; readonly count: number }[];
  }> {
    const range = and(
      gte(productAnalyticsEvents.occurredAt, filters.from),
      lt(productAnalyticsEvents.occurredAt, filters.to),
    );

    // Independent aggregates over the same range — run concurrently (M53).
    const [[totals], byEventName, bySurface, byFeature] = await Promise.all([
      this.db
        .select({
          eventCount: count(),
          activeUsers: countDistinct(productAnalyticsEvents.userId),
        })
        .from(productAnalyticsEvents)
        .where(range),
      this.db
        .select({
          eventName: productAnalyticsEvents.eventName,
          count: count(),
        })
        .from(productAnalyticsEvents)
        .where(range)
        .groupBy(productAnalyticsEvents.eventName),
      this.db
        .select({
          surface: productAnalyticsEvents.surface,
          count: count(),
        })
        .from(productAnalyticsEvents)
        .where(range)
        .groupBy(productAnalyticsEvents.surface),
      this.db
        .select({
          feature: sql<string>`${productAnalyticsEvents.propertiesJson}->>'feature'`,
          count: count(),
        })
        .from(productAnalyticsEvents)
        .where(
          and(
            range,
            sql`${productAnalyticsEvents.propertiesJson}->>'feature' is not null`,
          ),
        )
        .groupBy(sql`${productAnalyticsEvents.propertiesJson}->>'feature'`),
    ]);

    return {
      eventCount: Number(totals?.eventCount ?? 0),
      activeUsers: Number(totals?.activeUsers ?? 0),
      byEventName: byEventName.map((r) => ({
        eventName: r.eventName,
        count: Number(r.count),
      })),
      bySurface: bySurface.map((r) => ({
        surface: r.surface,
        count: Number(r.count),
      })),
      byFeature: byFeature
        .filter((r) => r.feature)
        .map((r) => ({
          feature: r.feature,
          count: Number(r.count),
        })),
    };
  }

  async dailySeries(
    filters: ProductAnalyticsAggregateFilters,
  ): Promise<
    readonly { readonly day: string; readonly eventCount: number; readonly activeUsers: number }[]
  > {
    const dayBucket = sql<string>`to_char(date_trunc('day', ${productAnalyticsEvents.occurredAt}), 'YYYY-MM-DD')`;
    const rows = await this.db
      .select({
        day: dayBucket,
        eventCount: count(),
        activeUsers: countDistinct(productAnalyticsEvents.userId),
      })
      .from(productAnalyticsEvents)
      .where(
        and(
          gte(productAnalyticsEvents.occurredAt, filters.from),
          lt(productAnalyticsEvents.occurredAt, filters.to),
        ),
      )
      .groupBy(dayBucket)
      .orderBy(dayBucket);

    return rows.map((r) => ({
      day: String(r.day),
      eventCount: Number(r.eventCount),
      activeUsers: Number(r.activeUsers),
    }));
  }
}
