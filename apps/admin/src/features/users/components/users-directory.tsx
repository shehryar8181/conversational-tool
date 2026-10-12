'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent } from 'react';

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
    <Stack gap="md">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold text-foreground">Users</h1>
        <p className="text-sm text-muted-foreground">
          Administrative directory of registered accounts. Status changes are enforced on the next
          authenticated request.
        </p>
      </header>

      <form
        className="flex flex-col gap-2 md:flex-row md:items-end"
        onSubmit={onSearchSubmit}
        aria-label="Search users"
      >
        <label className="flex flex-1 flex-col gap-1 text-sm">
          <span>Search email or display name</span>
          <input
            className="rounded-md border border-border bg-background px-3 py-2"
            value={draftQ}
            onChange={(event) => setDraftQ(event.target.value)}
            maxLength={160}
            placeholder="email or name"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span>Status</span>
          <select
            className="rounded-md border border-border bg-background px-3 py-2"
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
        <Button type="submit">Search</Button>
      </form>

      {error ? <Banner tone="error">{error}</Banner> : null}
      {loading ? <LoadingState label="Loading users…" /> : null}

      {!loading && users && users.length === 0 ? (
        <Banner tone="info">No users match the current filters.</Banner>
      ) : null}

      {!loading && users && users.length > 0 ? (
        <>
          <p className="text-sm text-muted-foreground">
            Showing page {page} of {totalPages} ({total} total)
          </p>
          <ul className="m-0 grid list-none gap-3 p-0">
            {users.map((user) => (
              <li key={user.id}>
                <Link href={routes.userDetail(user.id)} className="no-underline">
                  <Card className="transition-colors hover:bg-accent/40">
                    <CardHeader>
                      <div className="flex flex-wrap items-center gap-2">
                        <CardTitle className="text-base">
                          {user.displayName?.trim() || user.email}
                        </CardTitle>
                        <Badge variant={user.status === 'ACTIVE' ? 'secondary' : 'outline'}>
                          {user.status}
                        </Badge>
                        {user.emailVerified ? (
                          <Badge variant="outline">verified</Badge>
                        ) : (
                          <Badge variant="outline">unverified</Badge>
                        )}
                      </div>
                      <CardDescription>{user.email}</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-1 text-sm text-muted-foreground">
                      <p className="font-mono text-xs">{user.id}</p>
                      <p>Created {formatTimestamp(user.createdAt)}</p>
                    </CardContent>
                  </Card>
                </Link>
              </li>
            ))}
          </ul>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={page <= 1 || loading}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
            >
              Previous
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={page >= totalPages || loading}
              onClick={() => setPage((current) => current + 1)}
            >
              Next
            </Button>
          </div>
        </>
      ) : null}
    </Stack>
  );
}
