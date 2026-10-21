'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';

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
import { initialsFor } from '../../../components/navigation/nav-items';
import { LoadingState } from '../../../components/feedback/loading-state';
import { ApiClientError, toUserFacingApiMessage } from '../../../lib/api/api-error';
import { routes } from '../../../lib/routes/routes';
import { fetchAdminMe } from '../../administration/services/admin-me-service';
import {
  getAdminUser,
  getAdminUserUsageSummary,
  listAdminUserDevices,
  listAdminUserSessions,
  revokeAdminUserDevice,
  revokeAdminUserSession,
  revokeAllAdminUserSessions,
  setAdminUserStatus,
  type AdminUserDetail,
  type AdminUserDevice,
  type AdminUserSession,
  type AdminUserUsageSummary,
} from '../services/user-admin-service';

function formatTimestamp(value: string): string {
  try {
    return new Date(value).toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
  } catch {
    return value;
  }
}

export function UserDetailPage({ userId }: { readonly userId: string }) {
  const [user, setUser] = useState<AdminUserDetail | null>(null);
  const [sessions, setSessions] = useState<readonly AdminUserSession[]>([]);
  const [devices, setDevices] = useState<readonly AdminUserDevice[]>([]);
  const [usage, setUsage] = useState<AdminUserUsageSummary | null>(null);
  const [permissions, setPermissions] = useState<readonly string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const canManage = permissions.includes('users:manage');
  const canReadDevices = permissions.includes('devices:read');
  const canRevokeDevices = permissions.includes('devices:revoke');
  const canSupport = permissions.includes('support:read');

  const reload = useCallback(
    async (signal?: AbortSignal) => {
      const me = await fetchAdminMe(undefined, signal);
      setPermissions(me.admin.permissions);
      const nextUser = await getAdminUser(userId, signal);
      setUser(nextUser);
      const nextSessions = await listAdminUserSessions(userId, signal);
      setSessions(nextSessions);
      if (me.admin.permissions.includes('devices:read')) {
        try {
          setDevices(await listAdminUserDevices(userId, signal));
        } catch {
          setDevices([]);
        }
      } else {
        setDevices([]);
      }
      try {
        setUsage(await getAdminUserUsageSummary(userId, signal));
      } catch {
        setUsage(null);
      }
    },
    [userId],
  );

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        await reload(controller.signal);
        setError(null);
      } catch (err) {
        if (controller.signal.aborted) {
          return;
        }
        setError(
          err instanceof ApiClientError
            ? toUserFacingApiMessage(err)
            : 'Unable to load user details.',
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    })();
    return () => controller.abort();
  }, [reload]);

  async function onToggleStatus() {
    if (!user || !canManage || busy) {
      return;
    }
    const nextStatus = user.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE';
    if (nextStatus === 'DISABLED') {
      const confirmed = window.confirm(
        `Disable ${user.email}? The account will be denied on the next authenticated request and active sessions will be revoked.`,
      );
      if (!confirmed) {
        return;
      }
    }
    setBusy(true);
    setMessage(null);
    setError(null);
    try {
      const result = await setAdminUserStatus(user.id, {
        status: nextStatus,
        expectedStatus: user.status,
        revokeSessions: nextStatus === 'DISABLED',
      });
      setUser(result.user);
      setMessage(
        nextStatus === 'DISABLED'
          ? `Account disabled. Sessions revoked: ${result.sessionsRevoked}.`
          : 'Account reactivated.',
      );
      setSessions(await listAdminUserSessions(user.id));
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? toUserFacingApiMessage(err)
          : 'Unable to update account status.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function onRevokeAllSessions() {
    if (!user || !canManage || busy) {
      return;
    }
    if (!window.confirm(`Revoke all sessions for ${user.email}?`)) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const count = await revokeAllAdminUserSessions(user.id);
      setSessions([]);
      setMessage(`Revoked ${count} session(s).`);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? toUserFacingApiMessage(err) : 'Unable to revoke sessions.',
      );
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return <LoadingState label="Loading user…" />;
  }
  if (!user) {
    return (
      <Stack gap="md">
        <Banner tone="error">{error ?? 'User not found.'}</Banner>
        <Link href={routes.users} className="text-sm text-foreground underline">
          Back to users
        </Link>
      </Stack>
    );
  }

  return (
    <Stack gap="md">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href={routes.users} className="text-sm text-foreground underline">
          Back to users
        </Link>
        {canSupport ? (
          <Link href={routes.supportUser(userId)} className="text-sm text-foreground underline">
            Support diagnostics
          </Link>
        ) : null}
      </div>

      <header className="page-header">
        <div className="flex min-w-0 items-center gap-4">
          <span className="admin-avatar size-14" aria-hidden="true">
            <span className="text-base">{initialsFor(user.displayName, user.email)}</span>
          </span>
          <div className="min-w-0">
            <p className="cue-eyebrow">Account</p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <h1 className="truncate text-[1.75rem] leading-tight font-semibold tracking-[-0.03em] text-foreground">
                {user.displayName?.trim() || user.email}
              </h1>
              <Badge variant={user.status === 'ACTIVE' ? 'secondary' : 'outline'}>
                {user.status}
              </Badge>
            </div>
            <p className="mt-0.5 text-sm text-muted-foreground">{user.email}</p>
          </div>
        </div>
      </header>

      {error ? <Banner tone="error">{error}</Banner> : null}
      {message ? <Banner tone="success">{message}</Banner> : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Account</CardTitle>
          <CardDescription>Canonical account fields used for administration.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-muted-foreground">
          <p className="font-mono text-xs text-foreground">{user.id}</p>
          <p>Email verified: {user.emailVerified ? 'yes' : 'no'}</p>
          <p>Created: {formatTimestamp(user.createdAt)}</p>
          <p>Updated: {formatTimestamp(user.updatedAt)}</p>
          {canManage ? (
            <Button type="button" disabled={busy} onClick={() => void onToggleStatus()}>
              {user.status === 'ACTIVE' ? 'Disable account' : 'Reactivate account'}
            </Button>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-base">Sessions</CardTitle>
            {canManage ? (
              <Button
                type="button"
                variant="outline"
                disabled={busy || sessions.length === 0}
                onClick={() => void onRevokeAllSessions()}
              >
                Revoke all
              </Button>
            ) : null}
          </div>
          <CardDescription>
            Active browser sessions. Revocation deletes persisted session rows; protected APIs fail
            on the next auth check.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {sessions.length === 0 ? (
            <p className="text-sm text-muted-foreground">No active sessions.</p>
          ) : (
            <ul className="m-0 list-none space-y-2 p-0">
              {sessions.map((session) => (
                <li
                  key={session.id}
                  className="flex flex-col gap-2 rounded-md border border-border p-3 text-sm md:flex-row md:items-center md:justify-between"
                >
                  <div className="space-y-1 text-muted-foreground">
                    <p className="font-mono text-xs text-foreground">{session.id}</p>
                    <p>Updated {formatTimestamp(session.updatedAt)}</p>
                    <p>Expires {formatTimestamp(session.expiresAt)}</p>
                    {session.userAgent ? <p className="truncate">{session.userAgent}</p> : null}
                  </div>
                  {canManage ? (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={busy}
                      onClick={() => {
                        void (async () => {
                          if (!window.confirm('Revoke this session?')) {
                            return;
                          }
                          setBusy(true);
                          setError(null);
                          try {
                            await revokeAdminUserSession(user.id, session.id);
                            setSessions((current) =>
                              current.filter((item) => item.id !== session.id),
                            );
                            setMessage('Session revoked.');
                          } catch (err) {
                            setError(
                              err instanceof ApiClientError
                                ? toUserFacingApiMessage(err)
                                : 'Unable to revoke session.',
                            );
                          } finally {
                            setBusy(false);
                          }
                        })();
                      }}
                    >
                      Revoke
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {canReadDevices ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Devices</CardTitle>
            <CardDescription>
              Desktop device registrations. Revoking a device does not revoke browser sessions.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {devices.length === 0 ? (
              <p className="text-sm text-muted-foreground">No devices registered.</p>
            ) : (
              <ul className="m-0 list-none space-y-2 p-0">
                {devices.map((device) => (
                  <li
                    key={device.id}
                    className="flex flex-col gap-2 rounded-md border border-border p-3 text-sm md:flex-row md:items-center md:justify-between"
                  >
                    <div className="space-y-1 text-muted-foreground">
                      <p className="text-foreground">
                        {device.name} <Badge variant="outline">{device.platform}</Badge>{' '}
                        {device.revokedAt ? <Badge variant="outline">revoked</Badge> : null}
                      </p>
                      <p className="font-mono text-xs">{device.id}</p>
                      <p>
                        Last seen{' '}
                        {device.lastSeenAt ? formatTimestamp(device.lastSeenAt) : 'unknown'}
                      </p>
                    </div>
                    {canRevokeDevices && !device.revokedAt ? (
                      <Button
                        type="button"
                        variant="outline"
                        disabled={busy}
                        onClick={() => {
                          void (async () => {
                            if (!window.confirm(`Revoke device ${device.name}?`)) {
                              return;
                            }
                            setBusy(true);
                            setError(null);
                            try {
                              await revokeAdminUserDevice(user.id, device.id);
                              setDevices(await listAdminUserDevices(user.id));
                              setMessage('Device revoked.');
                            } catch (err) {
                              setError(
                                err instanceof ApiClientError
                                  ? toUserFacingApiMessage(err)
                                  : 'Unable to revoke device.',
                              );
                            } finally {
                              setBusy(false);
                            }
                          })();
                        }}
                      >
                        Revoke
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      ) : null}

      {usage ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Usage summary (M37)</CardTitle>
            <CardDescription>
              Measurement only — not billing. Range {formatTimestamp(usage.from)} →{' '}
              {formatTimestamp(usage.to)}.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-2 text-sm text-muted-foreground sm:grid-cols-2">
            <p>Events: {usage.summary.eventCount}</p>
            <p>Succeeded: {usage.summary.succeededCount}</p>
            <p>Failed: {usage.summary.failedCount}</p>
            <p>Cancelled: {usage.summary.cancelledCount}</p>
            <p>
              Input tokens:{' '}
              {usage.summary.inputTokensSum === null ? 'unavailable' : usage.summary.inputTokensSum}
            </p>
            <p>
              Output tokens:{' '}
              {usage.summary.outputTokensSum === null
                ? 'unavailable'
                : usage.summary.outputTokensSum}
            </p>
            {permissions.includes('analytics:read') ? (
              <p className="sm:col-span-2">
                <Link
                  href={`${routes.analytics}?userId=${encodeURIComponent(userId)}`}
                  className="text-sm text-foreground underline"
                >
                  Open in AI analytics
                </Link>
              </p>
            ) : null}
          </CardContent>
        </Card>
      ) : null}
    </Stack>
  );
}
