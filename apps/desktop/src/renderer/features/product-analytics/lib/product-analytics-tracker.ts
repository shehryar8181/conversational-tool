import { getDesktopApi } from '../../../hooks/use-desktop-api.js';
import { randomUUID } from '../../../lib/random-uuid.js';

type ConsentState = boolean | null;

export type DesktopTrackableEvent = {
  readonly name:
    | 'product_session_started'
    | 'product_session_completed'
    | 'feature_used'
    | 'feature_first_used'
    | 'preferences_category_updated'
    | 'desktop_app_connected';
  readonly properties?: Record<string, unknown>;
  readonly eventId?: string;
  readonly occurredAt?: string;
};

/**
 * Renderer product analytics helper. Fail-closed; never throws into product flows.
 */
export function createDesktopProductAnalyticsTracker() {
  let consent: ConsentState = null;
  let consentLoad: Promise<boolean> | null = null;

  async function refreshConsent(): Promise<boolean> {
    const api = getDesktopApi();
    if (!api?.productAnalytics) {
      consent = false;
      return false;
    }
    try {
      const result = await api.productAnalytics.getConsent();
      consent = result.ok ? result.enabled : false;
    } catch {
      consent = false;
    }
    return consent === true;
  }

  async function ensureConsent(): Promise<boolean> {
    if (consent === true) return true;
    if (consent === false) return false;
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

  async function track(event: DesktopTrackableEvent): Promise<void> {
    try {
      const allowed = await ensureConsent();
      if (!allowed) {
        return;
      }
      const api = getDesktopApi();
      if (!api?.productAnalytics) {
        return;
      }
      await api.productAnalytics.track({
        events: [
          {
            eventId: event.eventId ?? randomUUID(),
            name: event.name,
            schemaVersion: '1',
            surface: 'desktop',
            ...(event.occurredAt ? { occurredAt: event.occurredAt } : {}),
            properties: event.properties ?? {},
          },
        ],
      });
    } catch {
      // Non-blocking.
    }
  }

  async function setConsent(enabled: boolean): Promise<boolean> {
    const api = getDesktopApi();
    if (!api?.productAnalytics) {
      return false;
    }
    const result = await api.productAnalytics.setConsent(enabled);
    if (result.ok) {
      invalidateConsent(result.enabled);
      return result.enabled;
    }
    return false;
  }

  return {
    track,
    setConsent,
    refreshConsent,
    invalidateConsent,
    getCachedConsent(): ConsentState {
      return consent;
    },
  };
}

export const desktopProductAnalytics = createDesktopProductAnalyticsTracker();
