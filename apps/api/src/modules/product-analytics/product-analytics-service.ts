import { randomUUID } from 'node:crypto';

import {
  ProductAnalyticsRepository,
  UsersRepository,
  type AppDatabase,
} from '@project/db';
import type { Logger } from '@project/telemetry';
import {
  PRODUCT_ANALYTICS_SCHEMA_VERSION,
  type ProductAnalyticsEvent,
  type ProductAnalyticsFeature,
  type ProductAnalyticsIngestBody,
} from '@project/validation';

import { ApiError } from '../../errors/api-error.js';
import { mapDatabaseErrorToApi } from '../../lib/map-database-error.js';
import {
  PRODUCT_ANALYTICS_MIN_COHORT,
  type AdminProductAnalyticsQuery,
  resolveProductAnalyticsRange,
} from './product-analytics-schemas.js';

function normalizeOccurredAt(value: string | undefined, now: Date): Date {
  if (!value) {
    return now;
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return now;
  }
  // Reject far-future timestamps; clamp skew to 5 minutes ahead.
  const maxFuture = now.getTime() + 5 * 60 * 1000;
  if (parsed.getTime() > maxFuture) {
    return now;
  }
  // Reject events older than 30 days from client clocks.
  const minPast = now.getTime() - 30 * 24 * 60 * 60 * 1000;
  if (parsed.getTime() < minPast) {
    return now;
  }
  return parsed;
}

export class ProductAnalyticsService {
  private readonly repo: ProductAnalyticsRepository;

  constructor(
    private readonly db: AppDatabase,
    private readonly logger?: Logger,
  ) {
    this.repo = new ProductAnalyticsRepository(db);
  }

  async getConsent(userId: string): Promise<{ enabled: boolean }> {
    try {
      const enabled = await this.requireActiveConsentState(userId);
      return { enabled };
    } catch (error) {
      throw mapDatabaseErrorToApi(error);
    }
  }

  /**
   * Update consent. When enabling, records preferences_category_updated after opt-in.
   * When disabling, records the preference change while consent is still true, then disables.
   */
  async setConsent(
    userId: string,
    enabled: boolean,
    surface: 'web' | 'desktop' = 'web',
  ): Promise<{ enabled: boolean }> {
    try {
      await this.assertActiveUser(userId);
      const previous = await this.repo.isConsentEnabled(userId);

      if (previous === enabled) {
        return { enabled };
      }

      if (enabled) {
        const next = await this.repo.setConsentEnabled(userId, true);
        await this.safeInsertPreferenceEvent(userId, surface, true);
        return { enabled: next };
      }

      await this.safeInsertPreferenceEvent(userId, surface, false);
      const next = await this.repo.setConsentEnabled(userId, false);
      return { enabled: next };
    } catch (error) {
      throw mapDatabaseErrorToApi(error);
    }
  }

  /**
   * Ingest allowlisted client events. Re-checks server-side consent.
   * Never throws for duplicate keys — returns inserted/duplicate counts.
   */
  async ingest(
    userId: string,
    body: ProductAnalyticsIngestBody,
  ): Promise<{ accepted: number; duplicates: number; discarded: number }> {
    try {
      // Single users-table read for active account + consent (M53).
      const consented = await this.requireActiveConsentState(userId);
      if (!consented) {
        return { accepted: 0, duplicates: 0, discarded: body.events.length };
      }

      const now = new Date();
      const rows = body.events.map((event) => this.toRow(userId, event, now));
      const result = await this.repo.insertIdempotentBatch(rows);
      return {
        accepted: result.inserted,
        duplicates: result.duplicates,
        discarded: 0,
      };
    } catch (error) {
      this.logger?.warn('product_analytics.ingest_failed', {
        userIdPresent: true,
        eventCount: body.events.length,
      });
      throw mapDatabaseErrorToApi(error);
    }
  }

  /**
   * Server-authoritative desktop connection event after a new device row is created.
   * Fail-closed on consent; never throws into the device registration path.
   */
  async recordDesktopAppConnected(userId: string, eventId: string): Promise<void> {
    try {
      const consented = await this.repo.isConsentEnabled(userId);
      if (!consented) {
        return;
      }
      await this.repo.insertIdempotentBatch([
        {
          id: eventId,
          userId,
          eventName: 'desktop_app_connected',
          schemaVersion: PRODUCT_ANALYTICS_SCHEMA_VERSION,
          surface: 'desktop',
          propertiesJson: {},
          occurredAt: new Date(),
        },
      ]);
    } catch (error) {
      this.logger?.warn('product_analytics.desktop_connected_failed', {
        reason: error instanceof Error ? error.name : 'unknown',
      });
    }
  }

  /**
   * Server-side feature adoption. Emits feature_first_used when this is the first
   * allowlisted feature event for the user, then always feature_used.
   * Never throws into the calling product path.
   */
  async recordFeatureUse(
    userId: string,
    feature: ProductAnalyticsFeature,
    surface: 'web' | 'desktop',
  ): Promise<void> {
    try {
      const consented = await this.repo.isConsentEnabled(userId);
      if (!consented) {
        return;
      }
      const now = new Date();
      const isFirst = !(await this.repo.hasFeatureEvent(userId, feature));
      const rows = [];
      if (isFirst) {
        rows.push({
          id: randomUUID(),
          userId,
          eventName: 'feature_first_used' as const,
          schemaVersion: PRODUCT_ANALYTICS_SCHEMA_VERSION,
          surface,
          propertiesJson: { feature },
          occurredAt: now,
        });
      }
      rows.push({
        id: randomUUID(),
        userId,
        eventName: 'feature_used' as const,
        schemaVersion: PRODUCT_ANALYTICS_SCHEMA_VERSION,
        surface,
        propertiesJson: { feature },
        occurredAt: now,
      });
      await this.repo.insertIdempotentBatch(rows);
    } catch (error) {
      this.logger?.warn('product_analytics.feature_use_failed', {
        reason: error instanceof Error ? error.name : 'unknown',
      });
    }
  }

  async getAdminReport(query: AdminProductAnalyticsQuery): Promise<{
    readonly from: string;
    readonly to: string;
    readonly interval: '[from, to)';
    readonly definitions: Record<string, string>;
    readonly summary: {
      readonly eventCount: number;
      readonly activeUsers: number;
      readonly byEventName: readonly { readonly eventName: string; readonly count: number }[];
      readonly bySurface: readonly { readonly surface: string; readonly count: number }[] | null;
      readonly byFeature: readonly { readonly feature: string; readonly count: number }[] | null;
      readonly daily: readonly {
        readonly day: string;
        readonly eventCount: number;
        readonly activeUsers: number;
      }[];
      readonly cohortSuppressed: boolean;
    };
  }> {
    try {
      const range = resolveProductAnalyticsRange(query);
      const [summary, daily] = await Promise.all([
        this.repo.summarize(range),
        this.repo.dailySeries(range),
      ]);

      const cohortSuppressed = summary.activeUsers > 0 && summary.activeUsers < PRODUCT_ANALYTICS_MIN_COHORT;

      return {
        from: range.from.toISOString(),
        to: range.to.toISOString(),
        interval: '[from, to)',
        definitions: {
          eventCount: 'Count of allowlisted product analytics events in the half-open UTC interval.',
          activeUsers:
            'Distinct consented user ids that emitted at least one product analytics event in the interval.',
          byFeature:
            'Counts of feature_used and feature_first_used events grouped by allowlisted feature enum.',
          cohortSuppression: `Surface and feature breakdowns are omitted when activeUsers is below ${PRODUCT_ANALYTICS_MIN_COHORT}.`,
          consent:
            'Only users with product_analytics_enabled=true can contribute events; disabled consent discards ingestion.',
        },
        summary: {
          eventCount: summary.eventCount,
          activeUsers: summary.activeUsers,
          byEventName: summary.byEventName,
          bySurface: cohortSuppressed ? null : summary.bySurface,
          byFeature: cohortSuppressed ? null : summary.byFeature,
          daily: daily.map((point) => ({
            day: point.day,
            eventCount: point.eventCount,
            // Suppress single-user daily active counts when overall cohort is tiny.
            activeUsers: cohortSuppressed && point.activeUsers < PRODUCT_ANALYTICS_MIN_COHORT
              ? 0
              : point.activeUsers,
          })),
          cohortSuppressed,
        },
      };
    } catch (error) {
      if (error instanceof RangeError) {
        throw new ApiError('VALIDATION_ERROR', error.message);
      }
      throw mapDatabaseErrorToApi(error);
    }
  }

  private toRow(userId: string, event: ProductAnalyticsEvent, now: Date) {
    return {
      id: event.eventId,
      userId,
      eventName: event.name,
      schemaVersion: event.schemaVersion,
      surface: event.surface,
      propertiesJson: { ...event.properties } as Record<string, unknown>,
      occurredAt: normalizeOccurredAt(event.occurredAt, now),
    };
  }

  private async safeInsertPreferenceEvent(
    userId: string,
    surface: 'web' | 'desktop',
    enabled: boolean,
  ): Promise<void> {
    try {
      await this.repo.insertIdempotentBatch([
        {
          id: randomUUID(),
          userId,
          eventName: 'preferences_category_updated',
          schemaVersion: PRODUCT_ANALYTICS_SCHEMA_VERSION,
          surface,
          propertiesJson: { category: 'product_analytics', enabled },
          occurredAt: new Date(),
        },
      ]);
    } catch (error) {
      this.logger?.warn('product_analytics.preference_event_failed', {
        reason: error instanceof Error ? error.name : 'unknown',
      });
    }
  }

  private async assertActiveUser(userId: string): Promise<void> {
    await this.requireActiveConsentState(userId);
  }

  /**
   * One users-row read: verifies ACTIVE account and returns product analytics consent.
   */
  private async requireActiveConsentState(userId: string): Promise<boolean> {
    const users = new UsersRepository(this.db);
    const user = await users.findActiveById(userId);
    if (!user || user.status !== 'ACTIVE') {
      throw new ApiError('FORBIDDEN', 'Account is not available.');
    }
    return Boolean(user.productAnalyticsEnabled);
  }
}
