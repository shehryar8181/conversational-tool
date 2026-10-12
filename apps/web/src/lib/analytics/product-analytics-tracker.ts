import {
  PRODUCT_ANALYTICS_SCHEMA_VERSION,
  productAnalyticsEventSchema,
  type ProductAnalyticsEvent,
} from '@project/validation';

import { apiClient } from '../api/api-client';

type ConsentState = boolean | null;

/**
 * Browser product analytics tracker (M52).
 * Fail-closed when consent is unknown/false. Never throws into product flows.
 */
export function createProductAnalyticsTracker(options?: {
  readonly surface?: 'web' | 'desktop';
  readonly fetchConsent?: () => Promise<boolean>;
  readonly ingest?: (events: ProductAnalyticsEvent[]) => Promise<void>;
}) {
  const surface = options?.surface ?? 'web';
  let consent: ConsentState = null;
  let consentLoad: Promise<boolean> | null = null;
  const recentIds = new Set<string>();

  async function refreshConsent(): Promise<boolean> {
    if (options?.fetchConsent) {
      try {
        consent = await options.fetchConsent();
      } catch {
        consent = false;
      }
      return consent;
    }
    try {
      const response = await apiClient.get<{ data: { enabled: boolean } }>(
        '/me/privacy/analytics',
      );
      consent = Boolean(response.data?.enabled);
    } catch {
      consent = false;
    }
    return consent === true;
  }

  async function ensureConsent(): Promise<boolean> {
    if (consent === true) {
      return true;
    }
    if (consent === false) {
      return false;
    }
    if (!consentLoad) {
      consentLoad = refreshConsent().finally(() => {
        consentLoad = null;
      });
    }
    return consentLoad;
  }

  function invalidateConsent(next?: boolean): void {
    consent = next === undefined ? null : next;
  }

  async function track(
    partial: Omit<ProductAnalyticsEvent, 'eventId' | 'schemaVersion' | 'surface'> & {
      eventId?: string;
      surface?: 'web' | 'desktop';
    },
  ): Promise<void> {
    try {
      const allowed = await ensureConsent();
      if (!allowed) {
        return;
      }
      const eventId = partial.eventId ?? crypto.randomUUID();
      if (recentIds.has(eventId)) {
        return;
      }
      const candidate = {
        ...partial,
        eventId,
        schemaVersion: PRODUCT_ANALYTICS_SCHEMA_VERSION,
        surface: partial.surface ?? surface,
      };
      const parsed = productAnalyticsEventSchema.safeParse(candidate);
      if (!parsed.success) {
        return;
      }
      recentIds.add(eventId);
      if (recentIds.size > 200) {
        const first = recentIds.values().next().value;
        if (first) {
          recentIds.delete(first);
        }
      }
      if (options?.ingest) {
        await options.ingest([parsed.data]);
        return;
      }
      await apiClient.post('/me/product-analytics/events', { events: [parsed.data] });
    } catch {
      // Non-blocking by design.
    }
  }

  return {
    track,
    invalidateConsent,
    refreshConsent,
    /** Test helper */
    getCachedConsent(): ConsentState {
      return consent;
    },
  };
}

export type ProductAnalyticsTracker = ReturnType<typeof createProductAnalyticsTracker>;

export const productAnalyticsTracker = createProductAnalyticsTracker();
