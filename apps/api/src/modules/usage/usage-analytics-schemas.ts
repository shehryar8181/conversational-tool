import { z } from 'zod';
import {
  AI_USAGE_FEATURES,
  AI_USAGE_OPERATIONS,
  AI_USAGE_OUTCOMES,
} from '@project/ai';

const featureSchema = z.enum(AI_USAGE_FEATURES);
const operationSchema = z.enum(AI_USAGE_OPERATIONS);
const outcomeSchema = z.enum(AI_USAGE_OUTCOMES);

/** Preset windows relative to request time (UTC). */
export const analyticsPresetSchema = z.enum(['24h', '7d', '30d', 'custom']);

export const adminUsageAnalyticsQuerySchema = z
  .object({
    preset: analyticsPresetSchema.default('7d'),
    from: z.string().datetime().optional(),
    to: z.string().datetime().optional(),
    feature: featureSchema.optional(),
    provider: z.string().trim().min(1).max(64).optional(),
    model: z.string().trim().min(1).max(128).optional(),
    outcome: outcomeSchema.optional(),
    userId: z.string().uuid().optional(),
    bucket: z.enum(['hour', 'day']).optional(),
    groupBy: z.enum(['provider', 'model', 'feature', 'operation']).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.preset === 'custom') {
      if (!value.from || !value.to) {
        ctx.addIssue({
          code: 'custom',
          message: 'Custom ranges require both from and to (ISO-8601 UTC).',
          path: ['from'],
        });
      }
    }
  });

export type AdminUsageAnalyticsQuery = z.infer<typeof adminUsageAnalyticsQuerySchema>;

const MAX_CUSTOM_RANGE_MS = 90 * 24 * 60 * 60 * 1000;

/**
 * Resolve a half-open [from, to) analytics window in UTC.
 * Presets are relative to `now` (exclusive end).
 */
export function resolveAnalyticsRange(
  query: AdminUsageAnalyticsQuery,
  now = new Date(),
): { from: Date; to: Date; bucket: 'hour' | 'day' } {
  const to = query.preset === 'custom' && query.to ? new Date(query.to) : now;
  let from: Date;
  let bucket: 'hour' | 'day';

  switch (query.preset) {
    case '24h':
      from = new Date(to.getTime() - 24 * 60 * 60 * 1000);
      bucket = 'hour';
      break;
    case '7d':
      from = new Date(to.getTime() - 7 * 24 * 60 * 60 * 1000);
      bucket = 'day';
      break;
    case '30d':
      from = new Date(to.getTime() - 30 * 24 * 60 * 60 * 1000);
      bucket = 'day';
      break;
    case 'custom':
      from = new Date(query.from!);
      bucket = to.getTime() - from.getTime() <= 48 * 60 * 60 * 1000 ? 'hour' : 'day';
      break;
    default: {
      const _exhaustive: never = query.preset;
      throw new Error(`Unsupported preset: ${_exhaustive}`);
    }
  }

  if (query.bucket) {
    bucket = query.bucket;
  }

  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
    throw new RangeError('Invalid analytics time range.');
  }
  if (from.getTime() >= to.getTime()) {
    throw new RangeError('Analytics range start must be before end.');
  }
  if (to.getTime() - from.getTime() > MAX_CUSTOM_RANGE_MS) {
    throw new RangeError('Analytics time range cannot exceed 90 days.');
  }

  return { from, to, bucket };
}

export const analyticsFilterFields = {
  feature: featureSchema,
  operation: operationSchema,
  outcome: outcomeSchema,
} as const;
