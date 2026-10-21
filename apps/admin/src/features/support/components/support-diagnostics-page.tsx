'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, LifeBuoy } from 'lucide-react';

import {
  Badge,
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
import { ApiClientError, toUserFacingApiMessage } from '../../../lib/api/api-error';
import { routes } from '../../../lib/routes/routes';
import {
  fetchSupportDiagnostics,
  type SupportDiagnostics,
} from '../services/support-admin-service';

function formatTimestamp(value: string): string {
  try {
    return new Date(value).toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
  } catch {
    return value;
  }
}

export function SupportDiagnosticsPage({ userId }: { readonly userId: string }) {
  const [data, setData] = useState<SupportDiagnostics | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        setData(await fetchSupportDiagnostics(userId, controller.signal));
        setError(null);
      } catch (err) {
        if (controller.signal.aborted) {
          return;
        }
        setError(
          err instanceof ApiClientError
            ? toUserFacingApiMessage(err)
            : 'Unable to load support diagnostics.',
        );
        setData(null);
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    })();
    return () => controller.abort();
  }, [userId]);

  if (loading) {
    return <LoadingState label="Loading support diagnostics…" />;
  }

  if (error || !data) {
    return <Banner tone="error">{error ?? 'Unable to load support diagnostics.'}</Banner>;
  }

  const usageSummary = data.usage?.summary as
    | {
        eventCount?: number;
        succeededCount?: number;
        failedCount?: number;
        inputTokensSum?: number | null;
        outputTokensSum?: number | null;
      }
    | undefined;

  return (
    <Stack gap="md">
      <PageHeader
        icon={LifeBuoy}
        eyebrow="People · Support"
        title="Support diagnostics"
        description={
          <>
            Read-only account diagnostics for authorized operators (
            <code className="text-xs">support:read</code>). Mutations use existing user-management
            permissions.
          </>
        }
        actions={
          <Button variant="outline" size="sm" asChild>
            <Link
              href={routes.userDetail(userId)}
              className="text-foreground no-underline hover:no-underline"
            >
              <ArrowLeft aria-hidden="true" />
              Back to account
            </Link>
          </Button>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Account</CardTitle>
          <CardDescription>{data.account.email}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2 text-sm sm:grid-cols-2">
          <p>
            Status: <Badge variant="secondary">{data.account.status}</Badge>
          </p>
          <p>Email verified: {data.account.emailVerified ? 'yes' : 'no'}</p>
          <p>Created: {formatTimestamp(data.account.createdAt)}</p>
          <p>Updated: {formatTimestamp(data.account.updatedAt)}</p>
          <p className="font-mono text-xs sm:col-span-2">{data.account.id}</p>
        </CardContent>
      </Card>

      {data.explanations.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Observed explanations</CardTitle>
            <CardDescription>Derived from trusted service state only.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="list-disc space-y-1 pl-5 text-sm">
              {data.explanations.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Sessions ({data.sessions.length})</CardTitle>
          <CardDescription>No raw tokens. Revocation requires users:manage.</CardDescription>
        </CardHeader>
        <CardContent>
          {data.sessions.length === 0 ? (
            <p className="text-sm text-muted-foreground">No active sessions.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {data.sessions.map((session) => (
                <li key={session.id} className="rounded-md border border-border px-3 py-2">
                  <p className="font-mono text-xs">{session.id}</p>
                  <p className="text-muted-foreground">
                    Expires {formatTimestamp(session.expiresAt)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Devices {data.devices ? `(${data.devices.length})` : '(unavailable)'}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {!data.devices ? (
            <p className="text-sm text-muted-foreground">
              Device list requires devices:read on this principal.
            </p>
          ) : data.devices.length === 0 ? (
            <p className="text-sm text-muted-foreground">No devices registered.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {data.devices.map((device) => (
                <li key={device.id} className="rounded-md border border-border px-3 py-2">
                  <p>
                    {device.name || 'Unnamed'} ({device.platform || 'unknown'})
                    {device.revokedAt ? ' — revoked' : ''}
                  </p>
                  <p className="font-mono text-xs text-muted-foreground">{device.id}</p>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {data.usage && usageSummary ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Usage summary (7d)</CardTitle>
            <CardDescription>
              Measurement only — not billing. {formatTimestamp(data.usage.from)} →{' '}
              {formatTimestamp(data.usage.to)}.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-2 text-sm text-muted-foreground sm:grid-cols-2">
            <p>Events: {usageSummary.eventCount ?? '—'}</p>
            <p>Succeeded: {usageSummary.succeededCount ?? '—'}</p>
            <p>Failed: {usageSummary.failedCount ?? '—'}</p>
            <p>
              Input tokens:{' '}
              {usageSummary.inputTokensSum === null || usageSummary.inputTokensSum === undefined
                ? 'unavailable'
                : usageSummary.inputTokensSum}
            </p>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Recent account audit events ({data.recentSecurityEvents.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {data.recentSecurityEvents.length === 0 ? (
            <p className="text-sm text-muted-foreground">No audit events for this account yet.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {data.recentSecurityEvents.map((event) => (
                <li key={event.id} className="rounded-md border border-border px-3 py-2">
                  <p className="font-mono text-xs">{event.action}</p>
                  <p className="text-muted-foreground">
                    {formatTimestamp(event.createdAt)} · {event.outcome}
                  </p>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-sm">
            <Link href={routes.audit} className="underline">
              Open full audit explorer
            </Link>
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Visibility limits</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            {data.limitations.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </Stack>
  );
}
