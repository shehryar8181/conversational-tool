'use client';

import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useSearchParams } from 'next/navigation';
import { BarChart3 } from 'lucide-react';

import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Stack,
} from '@project/ui';

import { BreakdownChart, type BreakdownSeries } from '../../../components/charts/breakdown-chart';
import { CHART_COLORS, formatCompactNumber } from '../../../components/charts/chart-primitives';
import { DonutChart } from '../../../components/charts/donut-chart';
import { TrendChart, type TrendChartProps } from '../../../components/charts/trend-chart';
import { Banner } from '../../../components/feedback/banner';
import { StatTile, type StatTone } from '../../../components/data/stat-tile';
import { LoadingState } from '../../../components/feedback/loading-state';
import { PageHeader } from '../../../components/layout/page-header';
import { ApiClientError, toUserFacingApiMessage } from '../../../lib/api/api-error';
import {
  ANALYTICS_FEATURES,
  ANALYTICS_OUTCOMES,
  ANALYTICS_PRESETS,
  fetchUsageAnalyticsBreakdown,
  fetchUsageAnalyticsOverview,
  fetchUsageAnalyticsTimeSeries,
  formatCompleteness,
  formatLatencyMs,
  formatTokenSum,
  type AnalyticsGroupBy,
  type AnalyticsPreset,
  type UsageAnalyticsFilters,
  type UsageAnalyticsSummary,
} from '../services/usage-analytics-service';

function formatTimestamp(value: string): string {
  try {
    return new Date(value).toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
  } catch {
    return value;
  }
}

function formatBucketTick(iso: string, bucket: 'hour' | 'day'): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat(undefined, {
    timeZone: 'UTC',
    ...(bucket === 'hour'
      ? { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }
      : { month: 'short', day: 'numeric' }),
  }).format(date);
}

const OUTCOME_SERIES: readonly BreakdownSeries[] = [
  { key: 'succeeded', label: 'Succeeded', color: CHART_COLORS.ok },
  { key: 'failed', label: 'Failed', color: CHART_COLORS.danger },
  { key: 'cancelled', label: 'Cancelled', color: CHART_COLORS.warn },
  { key: 'incomplete', label: 'Incomplete', color: CHART_COLORS.muted },
];

type TrendView = 'attempts' | 'tokens' | 'latency';

const TREND_VIEWS: readonly { readonly id: TrendView; readonly label: string }[] = [
  { id: 'attempts', label: 'Attempts' },
  { id: 'tokens', label: 'Tokens' },
  { id: 'latency', label: 'Latency' },
];

const TREND_CONFIG: Record<
  TrendView,
  Pick<TrendChartProps, 'series' | 'formatLeft' | 'formatRight'>
> = {
  attempts: {
    series: [
      {
        key: 'succeeded',
        label: 'Succeeded',
        color: CHART_COLORS.ok,
        kind: 'area',
        stackId: 'outcome',
      },
      {
        key: 'failed',
        label: 'Failed',
        color: CHART_COLORS.danger,
        kind: 'area',
        stackId: 'outcome',
      },
      {
        key: 'other',
        label: 'Cancelled / incomplete',
        color: CHART_COLORS.warn,
        kind: 'area',
        stackId: 'outcome',
      },
    ],
  },
  tokens: {
    formatLeft: formatCompactNumber,
    series: [
      {
        key: 'input',
        label: 'Input tokens',
        color: CHART_COLORS.brand,
        kind: 'bar',
        stackId: 'tokens',
      },
      {
        key: 'output',
        label: 'Output tokens',
        color: CHART_COLORS.cyan,
        kind: 'bar',
        stackId: 'tokens',
      },
    ],
  },
  latency: {
    formatRight: (value) => formatLatencyMs(value),
    series: [
      {
        key: 'attempts',
        label: 'Attempts',
        color: 'color-mix(in oklab, var(--brand-1) 38%, transparent)',
        kind: 'bar',
      },
      {
        key: 'latency',
        label: 'Avg latency',
        color: CHART_COLORS.info,
        kind: 'line',
        axis: 'right',
      },
    ],
  },
};

function OutcomeBreakdown({
  rows,
  label,
}: {
  rows: readonly (UsageAnalyticsSummary & { key: string })[];
  label: string;
}) {
  if (rows.length === 0) {
    return null;
  }
  const data = [...rows]
    .sort((a, b) => b.attemptCount - a.attemptCount)
    .map((row) => ({
      name: row.key,
      succeeded: row.succeededCount,
      failed: row.failedCount,
      cancelled: row.cancelledCount,
      incomplete: row.incompleteCount,
    }));
  return <BreakdownChart label={label} data={data} series={OUTCOME_SERIES} />;
}

function DataDetails({ children }: { children: ReactNode }) {
  return (
    <details className="admin-data-details mt-4">
      <summary>View data table</summary>
      {children}
    </details>
  );
}

function MetricCell({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: string | number;
  hint?: string;
  tone?: StatTone;
}) {
  return (
    <StatTile
      label={label}
      value={typeof value === 'number' ? value.toLocaleString() : value}
      hint={hint}
      tone={tone}
    />
  );
}

function SummaryTable({
  rows,
  caption,
  keyLabel,
}: {
  rows: readonly (UsageAnalyticsSummary & { key: string })[];
  caption: string;
  keyLabel: string;
}) {
  if (rows.length === 0) {
    return <p className="text-sm text-muted-foreground">No matching attempts in this period.</p>;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[40rem] border-collapse text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-border text-muted-foreground">
            <th scope="col" className="px-2 py-2 font-medium">
              {keyLabel}
            </th>
            <th scope="col" className="px-2 py-2 font-medium">
              Attempts
            </th>
            <th scope="col" className="px-2 py-2 font-medium">
              Succeeded
            </th>
            <th scope="col" className="px-2 py-2 font-medium">
              Failed
            </th>
            <th scope="col" className="px-2 py-2 font-medium">
              Cancelled
            </th>
            <th scope="col" className="px-2 py-2 font-medium">
              Incomplete
            </th>
            <th scope="col" className="px-2 py-2 font-medium">
              Input tokens
            </th>
            <th scope="col" className="px-2 py-2 font-medium">
              Output tokens
            </th>
            <th scope="col" className="px-2 py-2 font-medium">
              Measurement
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key} className="border-b border-border/60">
              <th scope="row" className="px-2 py-2 font-mono text-xs font-normal">
                {row.key}
              </th>
              <td className="px-2 py-2 tabular-nums">{row.attemptCount}</td>
              <td className="px-2 py-2 tabular-nums">{row.succeededCount}</td>
              <td className="px-2 py-2 tabular-nums">{row.failedCount}</td>
              <td className="px-2 py-2 tabular-nums">{row.cancelledCount}</td>
              <td className="px-2 py-2 tabular-nums">{row.incompleteCount}</td>
              <td className="px-2 py-2 tabular-nums">{formatTokenSum(row.inputTokensSum)}</td>
              <td className="px-2 py-2 tabular-nums">{formatTokenSum(row.outputTokensSum)}</td>
              <td className="px-2 py-2 text-xs">
                {formatCompleteness(row.eventsWithProviderReportedUsage, row.attemptCount)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function UsageAnalyticsDashboard() {
  const searchParams = useSearchParams();
  const initialUserId = searchParams.get('userId')?.trim() || '';

  const [preset, setPreset] = useState<AnalyticsPreset>('7d');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [feature, setFeature] = useState('');
  const [provider, setProvider] = useState('');
  const [model, setModel] = useState('');
  const [outcome, setOutcome] = useState('');
  const [userId, setUserId] = useState(initialUserId);
  const [applied, setApplied] = useState<UsageAnalyticsFilters>({
    preset: '7d',
    userId: initialUserId || undefined,
  });
  const [refreshKey, setRefreshKey] = useState(0);
  const [trendView, setTrendView] = useState<TrendView>('attempts');

  const [overview, setOverview] = useState<Awaited<
    ReturnType<typeof fetchUsageAnalyticsOverview>
  > | null>(null);
  const [timeseries, setTimeseries] = useState<Awaited<
    ReturnType<typeof fetchUsageAnalyticsTimeSeries>
  > | null>(null);
  const [byProvider, setByProvider] = useState<Awaited<
    ReturnType<typeof fetchUsageAnalyticsBreakdown>
  > | null>(null);
  const [byFeature, setByFeature] = useState<Awaited<
    ReturnType<typeof fetchUsageAnalyticsBreakdown>
  > | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const requestIdRef = useRef(0);

  const filtersKey = useMemo(
    () =>
      JSON.stringify({
        ...applied,
        refreshKey,
      }),
    [applied, refreshKey],
  );

  useEffect(() => {
    const controller = new AbortController();
    const requestId = ++requestIdRef.current;
    setLoading(true);
    void (async () => {
      try {
        const [summary, series, providerRows, featureRows] = await Promise.all([
          fetchUsageAnalyticsOverview(applied, controller.signal),
          fetchUsageAnalyticsTimeSeries(applied, controller.signal),
          fetchUsageAnalyticsBreakdown(
            applied,
            'provider' satisfies AnalyticsGroupBy,
            controller.signal,
          ),
          fetchUsageAnalyticsBreakdown(
            applied,
            'feature' satisfies AnalyticsGroupBy,
            controller.signal,
          ),
        ]);
        if (requestId !== requestIdRef.current) {
          return;
        }
        setOverview(summary);
        setTimeseries(series);
        setByProvider(providerRows);
        setByFeature(featureRows);
        setError(null);
      } catch (err) {
        if (controller.signal.aborted || requestId !== requestIdRef.current) {
          return;
        }
        setError(
          err instanceof ApiClientError
            ? toUserFacingApiMessage(err)
            : err instanceof Error
              ? err.message
              : 'Unable to load AI usage analytics.',
        );
        setOverview(null);
        setTimeseries(null);
        setByProvider(null);
        setByFeature(null);
      } finally {
        if (!controller.signal.aborted && requestId === requestIdRef.current) {
          setLoading(false);
        }
      }
    })();
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- filtersKey encodes applied + refresh
  }, [filtersKey]);

  function onApply(event: FormEvent) {
    event.preventDefault();
    if (preset === 'custom') {
      if (!customFrom || !customTo) {
        setError('Custom ranges require both start and end (UTC).');
        return;
      }
      setApplied({
        preset,
        from: new Date(customFrom).toISOString(),
        to: new Date(customTo).toISOString(),
        feature: feature || undefined,
        provider: provider.trim() || undefined,
        model: model.trim() || undefined,
        outcome: outcome || undefined,
        userId: userId.trim() || undefined,
      });
      return;
    }
    setApplied({
      preset,
      feature: feature || undefined,
      provider: provider.trim() || undefined,
      model: model.trim() || undefined,
      outcome: outcome || undefined,
      userId: userId.trim() || undefined,
    });
  }

  const summary = overview?.summary;
  const successRate =
    summary && summary.attemptCount > 0
      ? `${Math.round((summary.succeededCount / summary.attemptCount) * 1000) / 10}%`
      : 'n/a';

  return (
    <Stack gap="lg">
      <PageHeader
        icon={BarChart3}
        eyebrow="Insights"
        title="AI usage analytics"
        description="Aggregates persisted M37 provider attempts. Missing token measurements are never treated as zero. Monetary cost is not supported by stored data."
        actions={
          summary ? (
            <span className="cue-chip" data-tone="ok">
              <span className="cue-dot" />
              {successRate} success
            </span>
          ) : null
        }
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Filters</CardTitle>
          <CardDescription>
            UTC half-open interval [from, to). Maximum custom range is 90 days. Requires{' '}
            <code className="text-xs">analytics:read</code>.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="grid gap-3 md:grid-cols-2 lg:grid-cols-3"
            onSubmit={onApply}
            aria-label="Analytics filters"
          >
            <label className="flex flex-col gap-1 text-sm">
              <span>Period</span>
              <select
                className="rounded-md border border-border bg-background px-3 py-2"
                value={preset}
                onChange={(event) => setPreset(event.target.value as AnalyticsPreset)}
              >
                {ANALYTICS_PRESETS.map((value) => (
                  <option key={value} value={value}>
                    {value === '24h'
                      ? 'Last 24 hours'
                      : value === '7d'
                        ? 'Last 7 days'
                        : value === '30d'
                          ? 'Last 30 days'
                          : 'Custom range'}
                  </option>
                ))}
              </select>
            </label>
            {preset === 'custom' ? (
              <>
                <label className="flex flex-col gap-1 text-sm">
                  <span>From (local input → UTC)</span>
                  <input
                    type="datetime-local"
                    className="rounded-md border border-border bg-background px-3 py-2"
                    value={customFrom}
                    onChange={(event) => setCustomFrom(event.target.value)}
                    required
                  />
                </label>
                <label className="flex flex-col gap-1 text-sm">
                  <span>To (exclusive end)</span>
                  <input
                    type="datetime-local"
                    className="rounded-md border border-border bg-background px-3 py-2"
                    value={customTo}
                    onChange={(event) => setCustomTo(event.target.value)}
                    required
                  />
                </label>
              </>
            ) : null}
            <label className="flex flex-col gap-1 text-sm">
              <span>Feature</span>
              <select
                className="rounded-md border border-border bg-background px-3 py-2"
                value={feature}
                onChange={(event) => setFeature(event.target.value)}
              >
                <option value="">All features</option>
                {ANALYTICS_FEATURES.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span>Outcome</span>
              <select
                className="rounded-md border border-border bg-background px-3 py-2"
                value={outcome}
                onChange={(event) => setOutcome(event.target.value)}
              >
                <option value="">All outcomes</option>
                {ANALYTICS_OUTCOMES.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span>Provider</span>
              <input
                className="rounded-md border border-border bg-background px-3 py-2"
                value={provider}
                onChange={(event) => setProvider(event.target.value)}
                maxLength={64}
                placeholder="e.g. openai"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span>Model</span>
              <input
                className="rounded-md border border-border bg-background px-3 py-2"
                value={model}
                onChange={(event) => setModel(event.target.value)}
                maxLength={128}
                placeholder="e.g. gpt-4o"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span>Account ID (optional)</span>
              <input
                className="rounded-md border border-border bg-background px-3 py-2 font-mono text-xs"
                value={userId}
                onChange={(event) => setUserId(event.target.value)}
                maxLength={36}
                placeholder="UUID"
              />
            </label>
            <div className="flex items-end gap-2 md:col-span-2 lg:col-span-3">
              <Button type="submit" disabled={loading}>
                Apply filters
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={loading}
                onClick={() => setRefreshKey((value) => value + 1)}
              >
                Refresh
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {error ? (
        <Banner tone="error">
          {error}{' '}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="ml-2"
            onClick={() => setRefreshKey((value) => value + 1)}
          >
            Retry
          </Button>
        </Banner>
      ) : null}

      {loading && !overview ? <LoadingState label="Loading AI usage analytics…" /> : null}

      {overview && summary ? (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Overview</CardTitle>
              <CardDescription>
                {formatTimestamp(overview.from)} → {formatTimestamp(overview.to)} (
                {overview.interval}). {overview.definitions.attempt}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <MetricCell label="Provider attempts" value={summary.attemptCount} tone="brand" />
                <MetricCell
                  label="Succeeded"
                  value={summary.succeededCount}
                  hint={`Rate vs attempts: ${successRate}`}
                  tone="ok"
                />
                <MetricCell label="Failed" value={summary.failedCount} tone="danger" />
                <MetricCell label="Cancelled" value={summary.cancelledCount} tone="warn" />
                <MetricCell label="Incomplete" value={summary.incompleteCount} tone="warn" />
                <MetricCell
                  label="Known input tokens"
                  value={formatTokenSum(summary.inputTokensSum)}
                  hint="NULL/unavailable excluded from sum"
                />
                <MetricCell
                  label="Known output tokens"
                  value={formatTokenSum(summary.outputTokensSum)}
                />
                <MetricCell
                  label="Measurement completeness"
                  value={formatCompleteness(
                    summary.eventsWithProviderReportedUsage,
                    summary.attemptCount,
                  )}
                  hint={`${summary.eventsWithoutUsageMetadata} unavailable`}
                />
                <MetricCell
                  label="Avg attempt latency"
                  value={formatLatencyMs(summary.avgLatencyMs)}
                  hint="completedAt − startedAt (provider attempt)"
                  tone="info"
                />
              </dl>
              <p className="mt-3 text-xs text-muted-foreground">{overview.definitions.cost}</p>
              {summary.note ? (
                <p className="mt-2 text-xs text-muted-foreground">{summary.note}</p>
              ) : null}
            </CardContent>
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Outcome mix</CardTitle>
                <CardDescription>Share of provider attempts by final outcome.</CardDescription>
              </CardHeader>
              <CardContent>
                <DonutChart
                  label={`Outcome mix of ${summary.attemptCount} provider attempts`}
                  centerLabel="Attempts"
                  slices={[
                    {
                      key: 'succeeded',
                      label: 'Succeeded',
                      value: summary.succeededCount,
                      color: CHART_COLORS.ok,
                    },
                    {
                      key: 'failed',
                      label: 'Failed',
                      value: summary.failedCount,
                      color: CHART_COLORS.danger,
                    },
                    {
                      key: 'cancelled',
                      label: 'Cancelled',
                      value: summary.cancelledCount,
                      color: CHART_COLORS.warn,
                    },
                    {
                      key: 'incomplete',
                      label: 'Incomplete',
                      value: summary.incompleteCount,
                      color: CHART_COLORS.muted,
                    },
                  ]}
                />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Token mix</CardTitle>
                <CardDescription>
                  Known input vs output tokens. Unmeasured attempts are excluded, not counted as
                  zero.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {summary.inputTokensSum === null && summary.outputTokensSum === null ? (
                  <p className="text-sm text-muted-foreground">
                    No provider-reported token measurements in this period.
                  </p>
                ) : (
                  <DonutChart
                    label="Known input versus output tokens"
                    centerLabel="Tokens"
                    format={formatCompactNumber}
                    slices={[
                      {
                        key: 'input',
                        label: 'Input',
                        value: summary.inputTokensSum ?? 0,
                        color: CHART_COLORS.brand,
                      },
                      {
                        key: 'output',
                        label: 'Output',
                        value: summary.outputTokensSum ?? 0,
                        color: CHART_COLORS.cyan,
                      },
                    ]}
                  />
                )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
              <div className="space-y-1.5">
                <CardTitle className="text-base">Trends</CardTitle>
                <CardDescription>
                  UTC {timeseries?.bucket ?? overview.bucketHint} buckets. Empty buckets are omitted
                  (absence of matching attempts), not fabricated as zero consumption when metering
                  is incomplete.
                </CardDescription>
              </div>
              <div className="admin-chart-tabs" role="tablist" aria-label="Trend metric">
                {TREND_VIEWS.map((view) => (
                  <button
                    key={view.id}
                    type="button"
                    role="tab"
                    aria-selected={trendView === view.id}
                    onClick={() => setTrendView(view.id)}
                  >
                    {view.label}
                  </button>
                ))}
              </div>
            </CardHeader>
            <CardContent>
              {!timeseries || timeseries.points.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No time-series points for this period.
                </p>
              ) : (
                <>
                  <TrendChart
                    key={trendView}
                    label={`${TREND_VIEWS.find((view) => view.id === trendView)?.label} by UTC ${timeseries.bucket}`}
                    xKey="bucket"
                    formatX={(value) => formatBucketTick(value, timeseries.bucket)}
                    formatTooltipX={formatTimestamp}
                    data={timeseries.points.map((point) => ({
                      bucket: point.bucketStart,
                      attempts: point.attemptCount,
                      succeeded: point.succeededCount,
                      failed: point.failedCount,
                      other: point.cancelledCount + point.incompleteCount,
                      input: point.inputTokensSum,
                      output: point.outputTokensSum,
                      latency: point.avgLatencyMs ?? null,
                    }))}
                    {...TREND_CONFIG[trendView]}
                  />
                  <DataDetails>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[36rem] border-collapse text-left text-sm">
                        <caption className="sr-only">
                          Attempt and token trends by UTC {timeseries.bucket}
                        </caption>
                        <thead>
                          <tr className="border-b border-border text-muted-foreground">
                            <th scope="col" className="px-2 py-2 font-medium">
                              Bucket start (UTC)
                            </th>
                            <th scope="col" className="px-2 py-2 font-medium">
                              Attempts
                            </th>
                            <th scope="col" className="px-2 py-2 font-medium">
                              Succeeded
                            </th>
                            <th scope="col" className="px-2 py-2 font-medium">
                              Failed
                            </th>
                            <th scope="col" className="px-2 py-2 font-medium">
                              Input tokens
                            </th>
                            <th scope="col" className="px-2 py-2 font-medium">
                              Output tokens
                            </th>
                            <th scope="col" className="px-2 py-2 font-medium">
                              Avg latency
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {timeseries.points.map((point) => (
                            <tr key={point.bucketStart} className="border-b border-border/60">
                              <th scope="row" className="px-2 py-2 font-mono text-xs font-normal">
                                {formatTimestamp(point.bucketStart)}
                              </th>
                              <td className="px-2 py-2 tabular-nums">{point.attemptCount}</td>
                              <td className="px-2 py-2 tabular-nums">{point.succeededCount}</td>
                              <td className="px-2 py-2 tabular-nums">{point.failedCount}</td>
                              <td className="px-2 py-2 tabular-nums">
                                {formatTokenSum(point.inputTokensSum)}
                              </td>
                              <td className="px-2 py-2 tabular-nums">
                                {formatTokenSum(point.outputTokensSum)}
                              </td>
                              <td className="px-2 py-2 tabular-nums">
                                {formatLatencyMs(point.avgLatencyMs)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </DataDetails>
                </>
              )}
            </CardContent>
          </Card>

          <div className="grid gap-4 xl:grid-cols-2">
            <Card className="min-w-0">
              <CardHeader>
                <CardTitle className="text-base">By provider</CardTitle>
                <CardDescription>
                  Actual provider attributed on each M37 attempt (including fallbacks as separate
                  attempts).
                </CardDescription>
              </CardHeader>
              <CardContent>
                <OutcomeBreakdown
                  rows={byProvider?.rows ?? []}
                  label="Provider attempts by outcome"
                />
                {byProvider?.rows.length ? (
                  <DataDetails>
                    <SummaryTable
                      rows={byProvider.rows}
                      caption="Usage grouped by provider"
                      keyLabel="Provider"
                    />
                  </DataDetails>
                ) : (
                  <SummaryTable rows={[]} caption="Usage grouped by provider" keyLabel="Provider" />
                )}
              </CardContent>
            </Card>

            <Card className="min-w-0">
              <CardHeader>
                <CardTitle className="text-base">By feature</CardTitle>
                <CardDescription>
                  Controlled feature identifiers from persisted usage events.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <OutcomeBreakdown
                  rows={byFeature?.rows ?? []}
                  label="Feature attempts by outcome"
                />
                {byFeature?.rows.length ? (
                  <DataDetails>
                    <SummaryTable
                      rows={byFeature.rows}
                      caption="Usage grouped by feature"
                      keyLabel="Feature"
                    />
                  </DataDetails>
                ) : (
                  <SummaryTable rows={[]} caption="Usage grouped by feature" keyLabel="Feature" />
                )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Metering quality</CardTitle>
              <CardDescription>
                Only events that were successfully persisted can appear here. Failed writes with no
                durable recovery leave no row and cannot be reconstructed from the database alone.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-2 text-sm text-muted-foreground sm:grid-cols-2">
              <p>
                Provider-reported measurements:{' '}
                <span className="font-medium text-foreground">
                  {summary.eventsWithProviderReportedUsage}
                </span>
              </p>
              <p>
                Unavailable measurements:{' '}
                <span className="font-medium text-foreground">
                  {summary.eventsWithoutUsageMetadata}
                </span>
              </p>
              <p>
                Incomplete outcomes:{' '}
                <span className="font-medium text-foreground">{summary.incompleteCount}</span>
              </p>
              <p>
                Completeness:{' '}
                <span className="font-medium text-foreground">
                  {formatCompleteness(
                    summary.eventsWithProviderReportedUsage,
                    summary.attemptCount,
                  )}
                </span>
              </p>
            </CardContent>
          </Card>
        </>
      ) : null}
    </Stack>
  );
}
