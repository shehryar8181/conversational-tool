import type { IpcMainInvokeEvent } from 'electron';
import { z } from 'zod';

import type { DesktopConfig } from '../config/desktop-config.js';
import type { SenderTrustContext } from '../security/sender-validation.js';
import { isTrustedIpcSender } from '../security/sender-validation.js';
import { mainLogger } from '../lib/logger.js';
import {
  getProductAnalyticsConsent,
  ingestProductAnalyticsEvents,
  setProductAnalyticsConsent,
  type DesktopProductAnalyticsEvent,
} from './product-analytics-api-client.js';

const trackPayloadSchema = z
  .object({
    events: z
      .array(
        z
          .object({
            eventId: z.string().uuid(),
            name: z.string().min(1).max(64),
            schemaVersion: z.literal('1'),
            surface: z.literal('desktop'),
            occurredAt: z.string().datetime().optional(),
            properties: z.record(z.string(), z.unknown()).default({}),
          })
          .strict(),
      )
      .min(1)
      .max(20),
  })
  .strict();

const consentPayloadSchema = z.object({ enabled: z.boolean() }).strict();

export interface ProductAnalyticsHandlerContext {
  readonly getConfig: () => DesktopConfig;
  readonly getSenderTrustContext: () => SenderTrustContext;
}

let cachedConsent: boolean | null = null;

export function createProductAnalyticsHandlers(context: ProductAnalyticsHandlerContext) {
  return {
    getConsent: async (
      event: IpcMainInvokeEvent,
    ): Promise<{ ok: true; enabled: boolean } | { ok: false }> => {
      if (!isTrustedIpcSender(event.sender, context.getSenderTrustContext())) {
        return { ok: false };
      }
      const result = await getProductAnalyticsConsent(context.getConfig());
      cachedConsent = result.ok ? result.enabled : false;
      return result;
    },

    setConsent: async (
      event: IpcMainInvokeEvent,
      payload: unknown,
    ): Promise<{ ok: true; enabled: boolean } | { ok: false; message: string }> => {
      if (!isTrustedIpcSender(event.sender, context.getSenderTrustContext())) {
        return { ok: false, message: 'Untrusted sender.' };
      }
      const parsed = consentPayloadSchema.safeParse(payload);
      if (!parsed.success) {
        return { ok: false, message: 'Invalid consent payload.' };
      }
      const result = await setProductAnalyticsConsent(context.getConfig(), parsed.data.enabled);
      if (result.ok) {
        cachedConsent = result.enabled;
      } else {
        cachedConsent = false;
      }
      return result;
    },

    track: async (event: IpcMainInvokeEvent, payload: unknown): Promise<{ ok: boolean }> => {
      if (!isTrustedIpcSender(event.sender, context.getSenderTrustContext())) {
        return { ok: false };
      }
      try {
        const parsed = trackPayloadSchema.safeParse(payload);
        if (!parsed.success) {
          return { ok: false };
        }
        if (cachedConsent === null) {
          const consent = await getProductAnalyticsConsent(context.getConfig());
          cachedConsent = consent.ok ? consent.enabled : false;
        }
        if (!cachedConsent) {
          return { ok: true };
        }
        await ingestProductAnalyticsEvents(
          context.getConfig(),
          parsed.data.events as DesktopProductAnalyticsEvent[],
        );
        return { ok: true };
      } catch (error) {
        mainLogger.warn('Desktop product-analytics track failed', {
          reason: error instanceof Error ? error.name : 'unknown',
        });
        return { ok: false };
      }
    },

    clearConsentCache: (): void => {
      cachedConsent = null;
    },
  };
}

export function resetProductAnalyticsConsentCache(): void {
  cachedConsent = null;
}
