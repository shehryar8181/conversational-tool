import { z } from 'zod';

import { apiClient, type ApiClient } from '../../../lib/api/api-client';

/** Controlled feature identifiers matching M37 / API validation. */
export const ANALYTICS_FEATURES = [
  'question_detection',
  'answer_generation',
  'vision_understanding',
  'screen_coding',
  'screen_debugging',
  'translation',
  'suggested_reply',
  'resume_extraction',
  'realtime_transcription',
  'unknown',
] as const;

export const ANALYTICS_OUTCOMES = [
  'succeeded',
  'failed',
  'cancelled',
  'incomplete',
] as const;

export const ANALYTICS_PRESETS = ['24h', '7d', '30d', 'custom'] as const;

export type AnalyticsPreset = (typeof ANALYTICS_PRESETS)[number];
export type AnalyticsGroupBy = 'provider' | 'model' | 'feature' | 'operation';

const usageSummarySchema = z.object({
  attemptCount: z.number().int().nonnegative(),
  succeededCount: z.number().int().nonnegative(),
  failedCount: z.number().int().nonnegative(),
  cancelledCount: z.number().int().nonnegative(),
  incompleteCount: z.number().int().nonnegative(),
  eventsWithProviderReportedUsage: z.number().int().nonnegative(),
  eventsWithoutUsageMetadata: z.number().int().nonnegative(),
  inputTokensSum: z.number().nullable(),
  outputTokensSum: z.number().nullable(),
  totalTokensSum: z.number().nullable(),
  avgLatencyMs: z.number().nullable().optional(),
  note: z.string().optional(),
});

export type UsageAnalyticsSummary = z.infer<typeof usageSummarySchema>;

const overviewSchema = z.object({
  data: z.object({
    from: z.string(),
    to: z.string(),
    interval: z.string(),
    bucketHint: z.enum(['hour', 'day']),
    filters: z.object({
      feature: z.string().nullable(),
      provider: z.string().nullable(),
      model: z.string().nullable(),
      outcome: z.string().nullable(),
      userId: z.string().nullable(),
    }),
    definitions: z.object({
      attempt: z.string(),
      tokens: z.string(),
      latency: z.string(),
      cost: z.string(),
    }),
    summary: usageSummarySchema,
  }),
});

const timeseriesSchema = z.object({
  data: z.object({
    from: z.string(),
    to: z.string(),
    interval: z.string(),
    bucket: z.enum(['hour', 'day']),
    points: z.array(
      usageSummarySchema.extend({
        bucketStart: z.string(),
      }),
    ),
    note: z.string().optional(),
  }),
});

const breakdownSchema = z.object({
  data: z.object({
    from: z.string(),
    to: z.string(),
    interval: z.string(),
    groupBy: z.enum(['provider', 'model', 'feature', 'operation']),
    rows: z.array(
      usageSummarySchema.extend({
        key: z.string(),
      }),
    ),
  }),
});

export interface UsageAnalyticsFilters {
  readonly preset: AnalyticsPreset;
  readonly from?: string;
  readonly to?: string;
  readonly feature?: string;
  readonly provider?: string;
  readonly model?: string;
  readonly outcome?: string;
  readonly userId?: string;
}

function toQuery(filters: UsageAnalyticsFilters, extra?: Record<string, string>): string {
  const params = new URLSearchParams();
  params.set('preset', filters.preset);
  if (filters.preset === 'custom') {
    if (filters.from) params.set('from', filters.from);
    if (filters.to) params.set('to', filters.to);
  }
  if (filters.feature) params.set('feature', filters.feature);
  if (filters.provider) params.set('provider', filters.provider);
  if (filters.model) params.set('model', filters.model);
  if (filters.outcome) params.set('outcome', filters.outcome);
  if (filters.userId) params.set('userId', filters.userId);
  if (extra) {
    for (const [key, value] of Object.entries(extra)) {
      params.set(key, value);
    }
  }
  return params.toString();
}

export async function fetchUsageAnalyticsOverview(
  filters: UsageAnalyticsFilters,
  signal?: AbortSignal,
  client: ApiClient = apiClient,
) {
  const query = toQuery(filters);
  const payload = await client.get<unknown>(`/admin/usage/summary?${query}`, { signal });
  const parsed = overviewSchema.safeParse(payload);
  if (!parsed.success) {
    throw new Error('Invalid usage analytics overview response.');
  }
  return parsed.data.data;
}

export async function fetchUsageAnalyticsTimeSeries(
  filters: UsageAnalyticsFilters,
  signal?: AbortSignal,
  client: ApiClient = apiClient,
) {
  const query = toQuery(filters);
  const payload = await client.get<unknown>(`/admin/usage/timeseries?${query}`, { signal });
  const parsed = timeseriesSchema.safeParse(payload);
  if (!parsed.success) {
    throw new Error('Invalid usage analytics time-series response.');
  }
  return parsed.data.data;
}

export async function fetchUsageAnalyticsBreakdown(
  filters: UsageAnalyticsFilters,
  groupBy: AnalyticsGroupBy,
  signal?: AbortSignal,
  client: ApiClient = apiClient,
) {
  const query = toQuery(filters, { groupBy, limit: '50' });
  const payload = await client.get<unknown>(`/admin/usage/breakdown?${query}`, { signal });
  const parsed = breakdownSchema.safeParse(payload);
  if (!parsed.success) {
    throw new Error('Invalid usage analytics breakdown response.');
  }
  return parsed.data.data;
}

export function formatTokenSum(value: number | null | undefined): string {
  if (value === null || value === undefined) {
    return 'unavailable';
  }
  return value.toLocaleString();
}

export function formatCompleteness(reported: number, total: number): string {
  if (total === 0) {
    return 'n/a (no attempts)';
  }
  const pct = Math.round((reported / total) * 1000) / 10;
  return `${reported}/${total} provider-reported (${pct}%)`;
}

export function formatLatencyMs(value: number | null | undefined): string {
  if (value === null || value === undefined) {
    return 'unavailable';
  }
  return `${Math.round(value)} ms`;
}
