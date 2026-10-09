'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

import { Banner } from '../../../components/feedback/banner';
import { ConfirmDialog } from '../../../components/feedback/confirm-dialog';
import { EmptyState } from '../../../components/feedback/empty-state';
import { LoadingState } from '../../../components/feedback/loading-state';
import { PageHeader } from '../../../components/layout/page-header';
import { StatusLabel } from '../../../components/layout/status-label';
import { toUserFacingApiMessage } from '../../../lib/api/api-error';
import { routes } from '../../../lib/routes/routes';
import { sessionService } from '../services/session-service';
import type { AccountSession } from '../types/session';

export function SessionListPanel() {
  const router = useRouter();
  const [sessions, setSessions] = useState<AccountSession[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [revokeTarget, setRevokeTarget] = useState<AccountSession | null>(null);
  const [revokeOthersOpen, setRevokeOthersOpen] = useState(false);

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      setSessions(await sessionService.list(signal));
    } catch (err) {
      if (signal?.aborted || (err instanceof Error && err.name === 'AbortError')) {
        return;
      }
      setError(toUserFacingApiMessage(err));
      setSessions(null);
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

  async function onConfirmRevoke() {
    if (!revokeTarget) {
      return;
    }
    setPending(true);
    setError(null);
    try {
      const result = await sessionService.revoke(revokeTarget.id);
      if (result.wasCurrent) {
        router.replace(routes.login);
        router.refresh();
        return;
      }
      setRevokeTarget(null);
      await load();
    } catch (err) {
      setError(toUserFacingApiMessage(err));
    } finally {
      setPending(false);
    }
  }

  async function onConfirmRevokeOthers() {
    setPending(true);
    setError(null);
    try {
      await sessionService.revokeOthers();
      setRevokeOthersOpen(false);
      await load();
    } catch (err) {
      setError(toUserFacingApiMessage(err));
    } finally {
      setPending(false);
    }
  }

  if (loading) {
    return <LoadingState label="Loading sessions…" />;
  }

  return (
    <div className="stack">
      <PageHeader
        title="Sessions"
        subtitle="Active sessions for your account. Session tokens are never shown."
        actions={
          <button
            className="btn btn-secondary"
            type="button"
            onClick={() => setRevokeOthersOpen(true)}
            disabled={pending}
          >
            Sign out other sessions
          </button>
        }
      />
      {error ? <Banner tone="error">{error}</Banner> : null}
      {!sessions || sessions.length === 0 ? (
        <EmptyState title="No active sessions">
          Your sessions will appear here after sign-in.
        </EmptyState>
      ) : (
        <div className="card">
          <table className="table">
            <thead>
              <tr>
                <th>Status</th>
                <th>Updated</th>
                <th>Expires</th>
                <th>Client</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {sessions.map((session) => (
                <tr key={session.id}>
                  <td>
                    {session.isCurrent ? (
                      <StatusLabel tone="ok">Current</StatusLabel>
                    ) : (
                      <StatusLabel>Active</StatusLabel>
                    )}
                  </td>
                  <td>{new Date(session.updatedAt).toLocaleString()}</td>
                  <td>{new Date(session.expiresAt).toLocaleString()}</td>
                  <td className="muted">{session.userAgent ?? 'Unknown client'}</td>
                  <td>
                    <button
                      className="btn btn-secondary"
                      type="button"
                      onClick={() => setRevokeTarget(session)}
                      disabled={pending}
                    >
                      Revoke
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <ConfirmDialog
        open={Boolean(revokeTarget)}
        title={revokeTarget?.isCurrent ? 'Sign out this session?' : 'Revoke this session?'}
        description={
          revokeTarget?.isCurrent
            ? 'You will be signed out of the current browser session.'
            : 'The selected session will be invalidated.'
        }
        confirmLabel="Revoke session"
        danger
        pending={pending}
        onCancel={() => setRevokeTarget(null)}
        onConfirm={() => void onConfirmRevoke()}
      />
      <ConfirmDialog
        open={revokeOthersOpen}
        title="Sign out other sessions?"
        description="All sessions except the current one will be revoked."
        confirmLabel="Sign out others"
        danger
        pending={pending}
        onCancel={() => setRevokeOthersOpen(false)}
        onConfirm={() => void onConfirmRevokeOthers()}
      />
    </div>
  );
}
