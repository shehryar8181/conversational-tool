'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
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

import { ShieldCheck } from 'lucide-react';

import { Banner } from '../../../components/feedback/banner';
import { PageHeader } from '../../../components/layout/page-header';
import { LoadingState } from '../../../components/feedback/loading-state';
import { ApiClientError, toUserFacingApiMessage } from '../../../lib/api/api-error';
import { routes } from '../../../lib/routes/routes';
import {
  AUDIT_ACTION_OPTIONS,
  getAuditEvent,
  listAuditEvents,
  type AuditEvent,
} from '../services/audit-admin-service';

function formatTimestamp(value: string): string {
  try {
    return new Date(value).toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
  } catch {
    return value;
  }
}

export function AuditEventsPage() {
  const [view, setView] = useState<'all' | 'security'>('all');
  const [action, setAction] = useState('');
  const [page, setPage] = useState(1);
  const [events, setEvents] = useState<readonly AuditEvent[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [rangeNote, setRangeNote] = useState<string | null>(null);
  const [selected, setSelected] = useState<AuditEvent | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const requestIdRef = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    const requestId = ++requestIdRef.current;
    setLoading(true);
    void (async () => {
      try {
        const result = await listAuditEvents(
          {
            page,
            pageSize: 25,
            view,
            action: action || undefined,
          },
          controller.signal,
        );
        if (requestId !== requestIdRef.current) {
          return;
        }
        setEvents(result.events);
        setTotal(result.total);
        setTotalPages(result.totalPages);
        setRangeNote(
          result.from && result.to
            ? `${formatTimestamp(result.from)} → ${formatTimestamp(result.to)} (${result.interval})`
            : null,
        );
        setError(null);
      } catch (err) {
        if (controller.signal.aborted || requestId !== requestIdRef.current) {
          return;
        }
        setError(
          err instanceof ApiClientError
            ? toUserFacingApiMessage(err)
            : 'Unable to load audit events.',
        );
        setEvents([]);
      } finally {
        if (!controller.signal.aborted && requestId === requestIdRef.current) {
          setLoading(false);
        }
      }
    })();
    return () => controller.abort();
  }, [page, view, action]);

  function onFilterSubmit(event: FormEvent) {
    event.preventDefault();
    setPage(1);
  }

  async function onSelect(eventId: string) {
    setError(null);
    try {
      setSelected(await getAuditEvent(eventId));
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? toUserFacingApiMessage(err)
          : 'Unable to load audit event detail.',
      );
    }
  }

  return (
    <Stack gap="md">
      <PageHeader
        icon={ShieldCheck}
        eyebrow="Security"
        title="Audit & security events"
        description={
          <>
            Append-only administrative audit trail. Requires{' '}
            <code className="text-xs">audit:read</code>. Secrets, prompts, and transcripts are never
            stored here.
          </>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Filters</CardTitle>
          <CardDescription>
            Default window is the last 7 days (UTC, half-open). Maximum custom range is 90 days.
            {rangeNote ? ` Showing ${rangeNote}.` : null}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="flex flex-col gap-3 md:flex-row md:items-end"
            onSubmit={onFilterSubmit}
            aria-label="Audit filters"
          >
            <label className="flex flex-col gap-1 text-sm">
              <span>View</span>
              <select
                className="rounded-md border border-border bg-background px-3 py-2"
                value={view}
                onChange={(event) => {
                  setView(event.target.value as 'all' | 'security');
                  setPage(1);
                }}
              >
                <option value="all">All audit events</option>
                <option value="security">Security-focused subset</option>
              </select>
            </label>
            <label className="flex flex-1 flex-col gap-1 text-sm">
              <span>Action</span>
              <select
                className="rounded-md border border-border bg-background px-3 py-2"
                value={action}
                onChange={(event) => {
                  setAction(event.target.value);
                  setPage(1);
                }}
              >
                <option value="">All actions</option>
                {AUDIT_ACTION_OPTIONS.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </label>
            <Button type="submit" disabled={loading}>
              Apply
            </Button>
          </form>
        </CardContent>
      </Card>

      {error ? <Banner tone="error">{error}</Banner> : null}
      {loading ? <LoadingState label="Loading audit events…" /> : null}

      {!loading ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Events ({total})</CardTitle>
          </CardHeader>
          <CardContent>
            {events.length === 0 ? (
              <p className="text-sm text-muted-foreground">No audit events in this window.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[48rem] border-collapse text-left text-sm">
                  <caption className="sr-only">Administrative audit events</caption>
                  <thead>
                    <tr className="border-b border-border text-muted-foreground">
                      <th scope="col" className="px-2 py-2 font-medium">
                        Time (UTC)
                      </th>
                      <th scope="col" className="px-2 py-2 font-medium">
                        Action
                      </th>
                      <th scope="col" className="px-2 py-2 font-medium">
                        Actor
                      </th>
                      <th scope="col" className="px-2 py-2 font-medium">
                        Target
                      </th>
                      <th scope="col" className="px-2 py-2 font-medium">
                        Outcome
                      </th>
                      <th scope="col" className="px-2 py-2 font-medium">
                        Detail
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {events.map((event) => (
                      <tr key={event.id} className="border-b border-border/60">
                        <td className="px-2 py-2 font-mono text-xs">
                          {formatTimestamp(event.createdAt)}
                        </td>
                        <td className="px-2 py-2 font-mono text-xs">{event.action}</td>
                        <td className="px-2 py-2 font-mono text-xs">
                          {event.actorType === 'system'
                            ? 'system'
                            : (event.actorUserId?.slice(0, 8) ?? '—')}
                        </td>
                        <td className="px-2 py-2 font-mono text-xs">
                          {event.targetType}
                          {event.targetId ? `:${event.targetId.slice(0, 8)}` : ''}
                        </td>
                        <td className="px-2 py-2">{event.outcome}</td>
                        <td className="px-2 py-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => void onSelect(event.id)}
                          >
                            View
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="mt-3 flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={page <= 1 || loading}
                onClick={() => setPage((value) => Math.max(1, value - 1))}
              >
                Previous
              </Button>
              <span className="text-sm text-muted-foreground">
                Page {page} of {totalPages}
              </span>
              <Button
                type="button"
                variant="outline"
                disabled={page >= totalPages || loading}
                onClick={() => setPage((value) => value + 1)}
              >
                Next
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {selected ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Event detail</CardTitle>
            <CardDescription className="font-mono text-xs">{selected.id}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p>
              <span className="text-muted-foreground">Action:</span> {selected.action}
            </p>
            <p>
              <span className="text-muted-foreground">Outcome:</span> {selected.outcome}
            </p>
            <p>
              <span className="text-muted-foreground">Actor:</span> {selected.actorType}
              {selected.actorUserId ? ` (${selected.actorUserId})` : ''}
            </p>
            <p>
              <span className="text-muted-foreground">Target:</span> {selected.targetType}{' '}
              {selected.targetId ?? '—'}
            </p>
            {selected.targetType === 'user' && selected.targetId ? (
              <p>
                <Link
                  href={routes.userDetail(selected.targetId)}
                  className="text-foreground underline"
                >
                  Open account
                </Link>
                {' · '}
                <Link
                  href={routes.supportUser(selected.targetId)}
                  className="text-foreground underline"
                >
                  Support diagnostics
                </Link>
              </p>
            ) : null}
            <pre className="overflow-x-auto rounded-md border border-border bg-muted/30 p-3 text-xs">
              {JSON.stringify(selected.metadata, null, 2)}
            </pre>
            <Button type="button" variant="outline" onClick={() => setSelected(null)}>
              Close
            </Button>
          </CardContent>
        </Card>
      ) : null}
    </Stack>
  );
}
