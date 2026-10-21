'use client';

import { Gauge } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';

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
import { PageHeader } from '../../../components/layout/page-header';
import { toUserFacingApiMessage } from '../../../lib/api/api-error';
import { routes } from '../../../lib/routes/routes';
import {
  usagePortalService,
  type AccountEntitlements,
  type AccountUsageSummary,
} from '../services/usage-service';

function formatToken(value: number | null): string {
  if (value === null) {
    return 'unavailable';
  }
  return value.toLocaleString();
}

export function AccountUsagePanel() {
  const [usage, setUsage] = useState<AccountUsageSummary | null>(null);
  const [entitlements, setEntitlements] = useState<AccountEntitlements | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const [nextUsage, nextEntitlements] = await Promise.all([
        usagePortalService.getUsageSummary(signal),
        usagePortalService.getEntitlements(signal),
      ]);
      setUsage(nextUsage);
      setEntitlements(nextEntitlements);
    } catch (err) {
      if (signal?.aborted || (err instanceof Error && err.name === 'AbortError')) {
        return;
      }
      setError(toUserFacingApiMessage(err));
      setUsage(null);
      setEntitlements(null);
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  if (loading) {
    return <LoadingState label="Loading usage…" />;
  }

  if (error) {
    return (
      <Stack gap="md">
        <Banner tone="error">{error}</Banner>
        <Button type="button" variant="outline" onClick={() => void load()}>
          Retry
        </Button>
      </Stack>
    );
  }

  return (
    <Stack gap="md">
      <PageHeader
        icon={Gauge}
        eyebrow="Plan"
        title="AI usage & access"
        subtitle="Measurement and entitlement information for your account. This is not a bill or monetary cost."
      />
      <p className="text-sm">
        <Link href={routes.account} className="underline">
          Back to account
        </Link>
      </p>

      {usage ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Usage summary</CardTitle>
            <CardDescription>
              {new Date(usage.from).toLocaleString()} → {new Date(usage.to).toLocaleString()} (UTC
              range from the API). Missing token measurements are not treated as zero.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-2 text-sm sm:grid-cols-2">
            <p>Provider attempts: {usage.summary.eventCount}</p>
            <p>Succeeded: {usage.summary.succeededCount}</p>
            <p>Failed: {usage.summary.failedCount}</p>
            <p>Cancelled: {usage.summary.cancelledCount}</p>
            <p>Incomplete: {usage.summary.incompleteCount}</p>
            <p>
              Provider-reported measurements: {usage.summary.eventsWithProviderReportedUsage}/
              {usage.summary.eventCount || 0}
            </p>
            <p>Known input tokens: {formatToken(usage.summary.inputTokensSum)}</p>
            <p>Known output tokens: {formatToken(usage.summary.outputTokensSum)}</p>
            {usage.summary.note ? (
              <p className="text-muted-foreground sm:col-span-2">{usage.summary.note}</p>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {entitlements ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Access &amp; quotas</CardTitle>
            <CardDescription>
              Policy: {entitlements.policyName} ({entitlements.policyKey}). Limits come from the
              server entitlement service — not from this page.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div>
              <h3 className="mb-2 font-medium">Capabilities</h3>
              <ul className="grid gap-1 sm:grid-cols-2">
                {entitlements.capabilities.map((item) => (
                  <li key={item.capability} className="rounded-md border border-border px-3 py-2">
                    <span className="font-mono text-xs">{item.capability}</span>
                    <span className="ml-2 text-muted-foreground">
                      {item.allowed ? 'allowed' : 'not allowed'}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="mb-2 font-medium">Configured quotas</h3>
              {entitlements.quotas.length === 0 ? (
                <p className="text-muted-foreground">
                  No fixed quotas are configured for this policy. Usage above is informational only.
                </p>
              ) : (
                <ul className="space-y-2">
                  {entitlements.quotas.map((quota, index) => (
                    <li
                      key={`${quota.metric}-${quota.window}-${index}`}
                      className="rounded-md border border-border px-3 py-2"
                    >
                      <p>
                        {quota.metric} / {quota.window} — limit{' '}
                        {quota.limit === null ? 'unspecified' : quota.limit} ({quota.scope})
                      </p>
                      {quota.capability ? (
                        <p className="text-xs text-muted-foreground">{quota.capability}</p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </CardContent>
        </Card>
      ) : null}
    </Stack>
  );
}
