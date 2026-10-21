'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent } from 'react';

import { ChevronLeft, ChevronRight, Search, Users as UsersIcon } from 'lucide-react';

import { Button, Stack } from '@project/ui';

import { Banner } from '../../../components/feedback/banner';
import { LoadingState } from '../../../components/feedback/loading-state';
import { PageHeader } from '../../../components/layout/page-header';
import { initialsFor } from '../../../components/navigation/nav-items';
import { ApiClientError, toUserFacingApiMessage } from '../../../lib/api/api-error';
import { routes } from '../../../lib/routes/routes';
import { listAdminUsers, type AdminDirectoryUser } from '../services/user-admin-service';

function formatTimestamp(value: string): string {
  try {
    return new Date(value).toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
  } catch {
    return value;
  }
}

export function UsersDirectory() {
  const [users, setUsers] = useState<readonly AdminDirectoryUser[] | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [q, setQ] = useState('');
  const [draftQ, setDraftQ] = useState('');
  const [status, setStatus] = useState<'ALL' | 'ACTIVE' | 'DISABLED'>('ALL');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const requestIdRef = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    const requestId = ++requestIdRef.current;
    setLoading(true);
    void (async () => {
      try {
        const result = await listAdminUsers(
          {
            q: q || undefined,
            status: status === 'ALL' ? undefined : status,
            page,
            pageSize: 20,
            sort: 'createdAt_desc',
          },
          controller.signal,
        );
        if (requestId !== requestIdRef.current) {
          return;
        }
        setUsers(result.users);
        setTotal(result.total);
        setTotalPages(result.totalPages);
        setError(null);
      } catch (err) {
        if (controller.signal.aborted || requestId !== requestIdRef.current) {
          return;
        }
        setError(
          err instanceof ApiClientError
            ? toUserFacingApiMessage(err)
            : 'Unable to load user directory.',
        );
        setUsers(null);
      } finally {
        if (!controller.signal.aborted && requestId === requestIdRef.current) {
          setLoading(false);
        }
      }
    })();
    return () => controller.abort();
  }, [page, q, status]);

  function onSearchSubmit(event: FormEvent) {
    event.preventDefault();
    setPage(1);
    setQ(draftQ.trim());
  }

  return (
    <Stack gap="lg">
      <PageHeader
        icon={UsersIcon}
        eyebrow="People"
        title="Users"
        description="Administrative directory of registered accounts. Status changes are enforced on the next authenticated request."
        actions={
          !loading && users ? (
            <span className="cue-chip" data-tone="brand">
              {total.toLocaleString()} accounts
            </span>
          ) : null
        }
      />

      <form
        className="cue-surface flex flex-col gap-3 p-3 md:flex-row md:items-end"
        onSubmit={onSearchSubmit}
        aria-label="Search users"
      >
        <label className="flex flex-1 flex-col gap-1.5 text-xs font-medium text-muted-foreground">
          <span>Search email or display name</span>
          <span className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              className="h-10 w-full pr-3 pl-9 text-sm"
              value={draftQ}
              onChange={(event) => setDraftQ(event.target.value)}
              maxLength={160}
              placeholder="email or name"
            />
          </span>
        </label>
        <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground md:w-44">
          <span>Status</span>
          <select
            className="h-10 text-sm"
            value={status}
            onChange={(event) => {
              setPage(1);
              setStatus(event.target.value as 'ALL' | 'ACTIVE' | 'DISABLED');
            }}
          >
            <option value="ALL">All</option>
            <option value="ACTIVE">Active</option>
            <option value="DISABLED">Disabled</option>
          </select>
        </label>
        <Button type="submit" className="h-10 px-5">
          Search
        </Button>
      </form>

      {error ? <Banner tone="error">{error}</Banner> : null}
      {loading ? <LoadingState label="Loading users…" /> : null}

      {!loading && users && users.length === 0 ? (
        <Banner tone="info">No users match the current filters.</Banner>
      ) : null}

      {!loading && users && users.length > 0 ? (
        <>
          <div className="cue-surface cue-rise overflow-hidden">
            <div className="hidden grid-cols-[minmax(0,1fr)_9rem_12rem_1rem] gap-4 border-b border-[var(--surface-border)] px-[1.125rem] py-2.5 text-[11px] font-semibold tracking-[0.06em] text-muted-foreground uppercase md:grid">
              <span>Account</span>
              <span>Status</span>
              <span>Created</span>
              <span />
            </div>
            <ul className="m-0 list-none p-0">
              {users.map((user) => (
                <li key={user.id}>
                  <Link
                    href={routes.userDetail(user.id)}
                    className="admin-row-link md:grid md:grid-cols-[minmax(0,1fr)_9rem_12rem_1rem] md:gap-4"
                  >
                    <span className="flex min-w-0 flex-1 items-center gap-3">
                      <span className="admin-avatar" data-size="sm" aria-hidden="true">
                        <span>{initialsFor(user.displayName, user.email)}</span>
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-foreground">
                          {user.displayName?.trim() || user.email}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {user.email}
                        </span>
                      </span>
                    </span>
                    <span className="hidden flex-wrap items-center gap-1.5 sm:flex">
                      <span
                        className="cue-chip"
                        data-tone={user.status === 'ACTIVE' ? 'ok' : 'danger'}
                      >
                        <span className="cue-dot" />
                        {user.status}
                      </span>
                      <span
                        className="text-[11px] text-muted-foreground"
                        title={user.emailVerified ? 'Email verified' : 'Email not verified'}
                      >
                        {user.emailVerified ? 'verified' : 'unverified'}
                      </span>
                    </span>
                    <span className="hidden font-mono text-xs text-muted-foreground md:block">
                      Created {formatTimestamp(user.createdAt).slice(0, 10)}
                    </span>
                    <ChevronRight
                      className="size-4 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">
              Showing page {page} of {totalPages} ({total} total)
            </p>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={page <= 1 || loading}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
              >
                <ChevronLeft aria-hidden="true" />
                Previous
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={page >= totalPages || loading}
                onClick={() => setPage((current) => current + 1)}
              >
                Next
                <ChevronRight aria-hidden="true" />
              </Button>
            </div>
          </div>
        </>
      ) : null}
    </Stack>
  );
}
