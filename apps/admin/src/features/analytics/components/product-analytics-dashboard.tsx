'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';

import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Stack,
} from '@project/ui';

import { Banner } from '../../../components/feedback/banner';
import { LoadingState } from '../../../components/feedback/loading-state';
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

export function ProductAnalyticsDashboard() {
  const [preset, setPreset] = useState<ProductAnalyticsPreset>('7d');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [report, setReport] = useState<ProductAnalyticsReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (
      signal?: AbortSignal,
      overrides?: { readonly from?: string; readonly to?: string },
    ) => {
      setLoading(true);
      setError(null);
      try {
        const next = await productAnalyticsAdminService.getSummary(
          {
            preset,
            from:
              preset === 'custom'
                ? overrides?.from ??
                  (customFrom ? fromLocalInputValue(customFrom) : undefined)
                : undefined,
            to:
              preset === 'custom'
                ? overrides?.to ?? (customTo ? fromLocalInputValue(customTo) : undefined)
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

  // Auto-load only when the preset changes — not when synced custom date fields update.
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
    return <LoadingState label="Loading product analytics…" />;
  }

  return (
    <Stack gap="md">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold text-foreground">Product analytics</h1>
        <p className="text-sm text-muted-foreground">
          Aggregate first-party adoption metrics from consenting users. Distinct from{' '}
          <Link href={routes.analytics} className="underline">
            AI usage analytics
          </Link>
          . No prompts, transcripts, screenshots, or user identifiers are shown.
        </p>
      </header>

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
                {loading ? 'Loading…' : 'Apply'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {report ? (
        <>
          <div className="grid gap-3 md:grid-cols-2">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Event volume</CardTitle>
                <CardDescription>{report.definitions.eventCount}</CardDescription>
              </CardHeader>
              <CardContent className="text-3xl font-semibold">{report.summary.eventCount}</CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Active consenting users</CardTitle>
                <CardDescription>{report.definitions.activeUsers}</CardDescription>
              </CardHeader>
              <CardContent className="text-3xl font-semibold">{report.summary.activeUsers}</CardContent>
            </Card>
          </div>

          {report.summary.cohortSuppressed ? (
            <Banner tone="info">
              Surface and feature breakdowns are hidden because the active-user cohort is below the
              privacy threshold ({report.definitions.cohortSuppression}).
            </Banner>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle className="text-base">By event name</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              {report.summary.byEventName.length === 0 ? (
                <p className="text-sm text-muted-foreground">No events in this range.</p>
              ) : (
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
              )}
            </CardContent>
          </Card>

          {report.summary.byFeature ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Feature adoption</CardTitle>
                <CardDescription>{report.definitions.byFeature}</CardDescription>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                {report.summary.byFeature.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No feature events in this range.</p>
                ) : (
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-border">
                        <th className="py-2 pr-4 font-medium">Feature</th>
                        <th className="py-2 font-medium">Count</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.summary.byFeature.map((row) => (
                        <tr key={row.feature} className="border-b border-border/60">
                          <td className="py-2 pr-4 font-mono text-xs">{row.feature}</td>
                          <td className="py-2">{row.count}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </CardContent>
            </Card>
          ) : null}

          {report.summary.bySurface ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">By surface</CardTitle>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="py-2 pr-4 font-medium">Surface</th>
                      <th className="py-2 font-medium">Count</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.summary.bySurface.map((row) => (
                      <tr key={row.surface} className="border-b border-border/60">
                        <td className="py-2 pr-4 font-mono text-xs">{row.surface}</td>
                        <td className="py-2">{row.count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Daily series</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              {report.summary.daily.length === 0 ? (
                <p className="text-sm text-muted-foreground">No daily buckets in this range.</p>
              ) : (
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
              )}
            </CardContent>
          </Card>
        </>
      ) : null}
    </Stack>
  );
}
