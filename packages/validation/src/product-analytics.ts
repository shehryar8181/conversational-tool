import { z } from 'zod';

/**
 * First-party product analytics event contract (M52).
 * Allowlisted names and properties only — no free-form payloads.
 */

export const PRODUCT_ANALYTICS_SCHEMA_VERSION = '1' as const;

export const productAnalyticsSurfaceSchema = z.enum(['web', 'desktop']);

export const productAnalyticsFeatureSchema = z.enum([
  'behavioral_assistance',
  'technical_assistance',
  'system_design_assistance',
  'coding_assistance',
  'debugging_assistance',
  'screen_assistance',
  'multilingual_assistance',
  'language_barrier_assistance',
  'meeting_assistance',
  'client_business_assistance',
  'resume_profile_assistance',
]);

export type ProductAnalyticsFeature = z.infer<typeof productAnalyticsFeatureSchema>;

const eventIdSchema = z.string().uuid();
const occurredAtSchema = z.string().datetime().optional();

const baseEventFields = {
  eventId: eventIdSchema,
  schemaVersion: z.literal(PRODUCT_ANALYTICS_SCHEMA_VERSION),
  surface: productAnalyticsSurfaceSchema,
  occurredAt: occurredAtSchema,
};

export const desktopAppConnectedEventSchema = z
  .object({
    ...baseEventFields,
    name: z.literal('desktop_app_connected'),
    properties: z.object({}).strict().default({}),
  })
  .strict();

export const productSessionStartedEventSchema = z
  .object({
    ...baseEventFields,
    name: z.literal('product_session_started'),
    properties: z
      .object({
        feature: productAnalyticsFeatureSchema.optional(),
      })
      .strict()
      .default({}),
  })
  .strict();

export const productSessionCompletedEventSchema = z
  .object({
    ...baseEventFields,
    name: z.literal('product_session_completed'),
    properties: z
      .object({
        feature: productAnalyticsFeatureSchema.optional(),
        durationBucket: z.enum(['under_1m', '1_to_5m', '5_to_15m', 'over_15m']).optional(),
      })
      .strict()
      .default({}),
  })
  .strict();

export const featureFirstUsedEventSchema = z
  .object({
    ...baseEventFields,
    name: z.literal('feature_first_used'),
    properties: z
      .object({
        feature: productAnalyticsFeatureSchema,
      })
      .strict(),
  })
  .strict();

export const featureUsedEventSchema = z
  .object({
    ...baseEventFields,
    name: z.literal('feature_used'),
    properties: z
      .object({
        feature: productAnalyticsFeatureSchema,
      })
      .strict(),
  })
  .strict();

export const preferencesCategoryUpdatedEventSchema = z
  .object({
    ...baseEventFields,
    name: z.literal('preferences_category_updated'),
    properties: z
      .object({
        category: z.enum(['product_analytics']),
        enabled: z.boolean(),
      })
      .strict(),
  })
  .strict();

export const productAnalyticsEventSchema = z.discriminatedUnion('name', [
  desktopAppConnectedEventSchema,
  productSessionStartedEventSchema,
  productSessionCompletedEventSchema,
  featureFirstUsedEventSchema,
  featureUsedEventSchema,
  preferencesCategoryUpdatedEventSchema,
]);

export type ProductAnalyticsEvent = z.infer<typeof productAnalyticsEventSchema>;

export const productAnalyticsEventNameSchema = z.enum([
  'desktop_app_connected',
  'product_session_started',
  'product_session_completed',
  'feature_first_used',
  'feature_used',
  'preferences_category_updated',
]);

export type ProductAnalyticsEventName = z.infer<typeof productAnalyticsEventNameSchema>;

/** Max events per ingestion request. */
export const PRODUCT_ANALYTICS_MAX_BATCH = 20;

export const productAnalyticsIngestBodySchema = z
  .object({
    events: z.array(productAnalyticsEventSchema).min(1).max(PRODUCT_ANALYTICS_MAX_BATCH),
  })
  .strict();

export type ProductAnalyticsIngestBody = z.infer<typeof productAnalyticsIngestBodySchema>;

export const updateProductAnalyticsConsentSchema = z
  .object({
    enabled: z.boolean(),
  })
  .strict();

export type UpdateProductAnalyticsConsent = z.infer<typeof updateProductAnalyticsConsentSchema>;

/**
 * Map desktop conversation modes to allowlisted product analytics features.
 * Modes without a dedicated product capability are omitted (no event property).
 */
export function mapConversationModeToAnalyticsFeature(
  mode: string,
): ProductAnalyticsFeature | null {
  switch (mode) {
    case 'behavioral_interview':
      return 'behavioral_assistance';
    case 'technical_interview':
      return 'technical_assistance';
    case 'system_design':
      return 'system_design_assistance';
    case 'coding':
      return 'coding_assistance';
    case 'debugging':
      return 'debugging_assistance';
    case 'meeting':
      return 'meeting_assistance';
    case 'client_call':
      return 'client_business_assistance';
    case 'language_support':
      return 'language_barrier_assistance';
    default:
      return null;
  }
}

/** Duration buckets for session completion (no precise timestamps exposed). */
export function bucketSessionDurationMs(durationMs: number): 'under_1m' | '1_to_5m' | '5_to_15m' | 'over_15m' {
  if (durationMs < 60_000) return 'under_1m';
  if (durationMs < 5 * 60_000) return '1_to_5m';
  if (durationMs < 15 * 60_000) return '5_to_15m';
  return 'over_15m';
}
