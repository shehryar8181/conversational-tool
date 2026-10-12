import { z } from 'zod';

/** Preset windows relative to request time (UTC). Same conventions as M43. */
export const productAnalyticsPresetSchema = z.enum(['24h', '7d', '30d', 'custom']);

export const adminProductAnalyticsQuerySchema = z
  .object({
    preset: productAnalyticsPresetSchema.default('7d'),
    from: z.string().datetime().optional(),
    to: z.string().datetime().optional(),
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

export type AdminProductAnalyticsQuery = z.infer<typeof adminProductAnalyticsQuerySchema>;

const MAX_CUSTOM_RANGE_MS = 90 * 24 * 60 * 60 * 1000;

/**
 * Resolve a half-open [from, to) analytics window in UTC.
 */
export function resolveProductAnalyticsRange(
  query: AdminProductAnalyticsQuery,
  now = new Date(),
): { from: Date; to: Date } {
  const to = query.preset === 'custom' && query.to ? new Date(query.to) : now;
  let from: Date;

  switch (query.preset) {
    case '24h':
      from = new Date(to.getTime() - 24 * 60 * 60 * 1000);
      break;
    case '7d':
      from = new Date(to.getTime() - 7 * 24 * 60 * 60 * 1000);
      break;
    case '30d':
      from = new Date(to.getTime() - 30 * 24 * 60 * 60 * 1000);
      break;
    case 'custom':
      from = new Date(query.from!);
      break;
    default: {
      const _exhaustive: never = query.preset;
      throw new Error(`Unsupported preset: ${_exhaustive}`);
    }
  }

  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
    throw new RangeError('Invalid product analytics time range.');
  }
  if (from.getTime() >= to.getTime()) {
    throw new RangeError('Product analytics range start must be before end.');
  }
  if (to.getTime() - from.getTime() > MAX_CUSTOM_RANGE_MS) {
    throw new RangeError('Product analytics time range cannot exceed 90 days.');
  }

  return { from, to };
}

/** Suppress fine-grained breakdowns when the active-user cohort is tiny. */
export const PRODUCT_ANALYTICS_MIN_COHORT = 5;
