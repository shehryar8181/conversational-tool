'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Activity, MousePointerClick, UsersRound } from 'lucide-react';

import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Stack,
} from '@project/ui';

import { BreakdownChart } from '../../../components/charts/breakdown-chart';
import { CHART_COLORS } from '../../../components/charts/chart-primitives';
import { DonutChart } from '../../../components/charts/donut-chart';
import { TrendChart } from '../../../components/charts/trend-chart';
import { Banner } from '../../../components/feedback/banner';
import { StatTile } from '../../../components/data/stat-tile';
import { LoadingState } from '../../../components/feedback/loading-state';
import { PageHeader } from '../../../components/layout/page-header';
import { toUserFacingApiMessage } from '../../../lib/api/api-error';
import { routes } from '../../../lib/routes/routes';
import {
  PRODUCT_ANALYTICS_PRESETS,
  productAnalyticsAdminService,
  type ProductAnalyticsPreset,
  type ProductAnalyticsReport,
} from '../services/product-analytics-service';

function toLocalInputValue(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function fromLocalInputValue(value: string): string {
  return new Date(value).toISOString();
}

function formatDayTick(day: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) {
    return day;
  }
  return new Intl.DateTimeFormat(undefined, {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
  }).format(date);
}

const COUNT_SERIES = [{ key: 'count', label: 'Events', color: CHART_COLORS.brand }] as const;

export function ProductAnalyticsDashboard() {
  const [preset, setPreset] = useState<ProductAnalyticsPreset>('7d');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [report, setReport] = useState<ProductAnalyticsReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (signal?: AbortSignal, overrides?: { readonly from?: string; readonly to?: string }) => {
      setLoading(true);
      setError(null);
      try {
        const next = await productAnalyticsAdminService.getSummary(
          {
            preset,
            from:
              preset === 'custom'
                ? (overrides?.from ?? (customFrom ? fromLocalInputValue(customFrom) : undefined))
                : undefined,
            to:
              preset === 'custom'
                ? (overrides?.to ?? (customTo ? fromLocalInputValue(customTo) : undefined))
                : undefined,
          },
          signal,
        );
        setReport(next);
        // Sync display fields without putting them in effect deps (avoids double-fetch).
        if (preset !== 'custom') {
          setCustomFrom(toLocalInputValue(next.from));
          setCustomTo(toLocalInputValue(next.to));
        }
      } catch (err) {
        if (signal?.aborted || (err instanceof Error && err.name === 'AbortError')) {
          return;
        }
        setError(toUserFacingApiMessage(err));
        setReport(null);
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [preset, customFrom, customTo],
  );

  // Auto-load only when the preset changes â€” not when synced custom date fields update.
  useEffect(() => {
    if (preset === 'custom') {
      return;
    }
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional: preset-driven load only
  }, [preset]);

  function onApply(event: FormEvent) {
    event.preventDefault();
    void load();
  }

  if (loading && !report) {
    return <LoadingState label="Loading product analyticsâ€¦" />;
  }

  return (
    <Stack gap="lg">
      <PageHeader
        icon={MousePointerClick}
        eyebrow="Insights"
        title="Product analytics"
        description={
          <>
            Aggregate first-party adoption metrics from consenting users. Distinct from{' '}
            <Link href={routes.analytics} className="underline">
              AI usage analytics
            </Link>
            . No prompts, transcripts, screenshots, or user identifiers are shown.
          </>
        }
      />

      {error ? <Banner tone="error">{error}</Banner> : null}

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
            aria-label="Product analytics filters"
          >
            <label className="flex flex-col gap-1 text-sm">
              <span>Period</span>
              <select
                className="rounded-md border border-border bg-background px-3 py-2"
                value={preset}
                onChange={(event) => setPreset(event.target.value as ProductAnalyticsPreset)}
              >
                {PRODUCT_ANALYTICS_PRESETS.map((value) => (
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
                  <span>From</span>
                  <input
                    type="datetime-local"
                    className="rounded-md border border-border bg-background px-3 py-2"
                    value={customFrom}
                    onChange={(event) => setCustomFrom(event.target.value)}
                    required
                  />
                </label>
                <label className="flex flex-col gap-1 text-sm">
                  <span>To (exclusive)</span>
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
            <div className="flex items-end">
              <Button type="submit" disabled={loading}>
                {loading ? 'Loadingâ€¦' : 'Apply'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {report ? (
        <>
          <dl className="cue-stagger grid gap-3 md:grid-cols-2">
            <StatTile
              label="Event volume"
              icon={Activity}
              tone="brand"
              value={report.summary.eventCount.toLocaleString()}
              hint={report.definitions.eventCount}
            />
            <StatTile
              label="Active consenting users"
              icon={UsersRound}
              tone="info"
              value={report.summary.activeUsers.toLocaleString()}
              hint={report.definitions.activeUsers}
            />
          </dl>

          {report.summary.cohortSuppressed ? (
            <Banner tone="info">
              Surface and feature breakdowns are hidden because the active-user cohort is below the
              privacy threshold ({report.definitions.cohortSuppression}).
            </Banner>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Daily activity</CardTitle>
              <CardDescription>Events and active consenting users per UTC day.</CardDescription>
            </CardHeader>
            <CardContent>
              {report.summary.daily.length === 0 ? (
                <p className="text-sm text-muted-foreground">No daily buckets in this range.</p>
              ) : (
                <>
                  <TrendChart
                    label="Daily product events and active users"
                    xKey="day"
                    formatX={formatDayTick}
                    formatTooltipX={(day) => `${day} (UTC)`}
                    data={report.summary.daily.map((row) => ({
                      day: row.day,
                      events: row.eventCount,
                      users: row.activeUsers,
                    }))}
                    series={[
                      { key: 'events', label: 'Events', color: CHART_COLORS.brand, kind: 'area' },
                      {
                        key: 'users',
                        label: 'Active users',
                        color: CHART_COLORS.cyan,
                        kind: 'line',
                        axis: 'right',
                      },
                    ]}
                  />
                  <details className="admin-data-details mt-4">
                    <summary>View data table</summary>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr className="border-b border-border">
                            <th className="py-2 pr-4 font-medium">Day (UTC)</th>
                            <th className="py-2 pr-4 font-medium">Events</th>
                            <th className="py-2 font-medium">Active users</th>
                          </tr>
                        </thead>
                        <tbody>
                          {report.summary.daily.map((row) => (
                            <tr key={row.day} className="border-b border-border/60">
                              <td className="py-2 pr-4 font-mono text-xs">{row.day}</td>
                              <td className="py-2 pr-4">{row.eventCount}</td>
                              <td className="py-2">{row.activeUsers}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </details>
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">By event name</CardTitle>
              <CardDescription>Top events by volume in the selected range.</CardDescription>
            </CardHeader>
            <CardContent>
              {report.summary.byEventName.length === 0 ? (
                <p className="text-sm text-muted-foreground">No events in this range.</p>
              ) : (
                <>
                  <BreakdownChart
                    label="Product events by name"
                    maxRows={12}
                    series={COUNT_SERIES}
                    data={[...report.summary.byEventName]
                      .sort((a, b) => b.count - a.count)
                      .map((row) => ({ name: row.eventName, count: row.count }))}
                  />
                  <details className="admin-data-details mt-4">
                    <summary>View data table</summary>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr className="border-b border-border">
                            <th className="py-2 pr-4 font-medium">Event</th>
                            <th className="py-2 font-medium">Count</th>
                          </tr>
                        </thead>
                        <tbody>
                          {report.summary.byEventName.map((row) => (
                            <tr key={row.eventName} className="border-b border-border/60">
                              <td className="py-2 pr-4 font-mono text-xs">{row.eventName}</td>
                              <td className="py-2">{row.count}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </details>
                </>
              )}
            </CardContent>
          </Card>

          {report.summary.byFeature || report.summary.bySurface ? (
            <div className="grid gap-4 lg:grid-cols-2">
              {report.summary.byFeature ? (
                <Card className="min-w-0">
                  <CardHeader>
                    <CardTitle className="text-base">Feature adoption</CardTitle>
                    <CardDescription>{report.definitions.byFeature}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    {report.summary.byFeature.length === 0 ? (
                      <p className="text-sm text-muted-foreground">
                        No feature events in this range.
                      </p>
                    ) : (
                      <BreakdownChart
                        label="Feature adoption by event count"
                        series={COUNT_SERIES}
                        data={[...report.summary.byFeature]
                          .sort((a, b) => b.count - a.count)
                          .map((row) => ({ name: row.feature, count: row.count }))}
                      />
                    )}
                  </CardContent>
                </Card>
              ) : null}

              {report.summary.bySurface ? (
                <Card className="min-w-0">
                  <CardHeader>
                    <CardTitle className="text-base">By surface</CardTitle>
                    <CardDescription>Where events originated.</CardDescription>
                  </CardHeader>
                  <CardContent>
                    {report.summary.bySurface.length === 0 ? (
                      <p className="text-sm text-muted-foreground">
                        No surface data in this range.
                      </p>
                    ) : (
                      <DonutChart
                        label="Product events by surface"
                        centerLabel="Events"
                        slices={[...report.summary.bySurface]
                          .sort((a, b) => b.count - a.count)
                          .map((row) => ({
                            key: row.surface,
                            label: row.surface,
                            value: row.count,
                          }))}
                      />
                    )}
                  </CardContent>
                </Card>
              ) : null}
            </div>
          ) : null}
        </>
      ) : null}
    </Stack>
  );
}
