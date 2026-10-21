'use client';

import { History } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

import {
  Button,
  Card,
  CardContent,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@project/ui';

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
    <Stack gap="md">
      <PageHeader
        icon={History}
        eyebrow="Connections"
        title="Sessions"
        subtitle="Active sessions for your account. Session tokens are never shown."
        actions={
          <Button
            variant="outline"
            type="button"
            onClick={() => setRevokeOthersOpen(true)}
            disabled={pending}
          >
            Sign out other sessions
          </Button>
        }
      />
      {error ? <Banner tone="error">{error}</Banner> : null}
      {!sessions || sessions.length === 0 ? (
        <EmptyState title="No active sessions">
          Your sessions will appear here after sign-in.
        </EmptyState>
      ) : (
        <Card>
          <CardContent className="pt-6">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Status</TableHead>
                  <TableHead>Updated</TableHead>
                  <TableHead>Expires</TableHead>
                  <TableHead>Client</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {sessions.map((session) => (
                  <TableRow key={session.id}>
                    <TableCell>
                      {session.isCurrent ? (
                        <StatusLabel tone="ok">Current</StatusLabel>
                      ) : (
                        <StatusLabel>Active</StatusLabel>
                      )}
                    </TableCell>
                    <TableCell>{new Date(session.updatedAt).toLocaleString()}</TableCell>
                    <TableCell>{new Date(session.expiresAt).toLocaleString()}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {session.userAgent ?? 'Unknown client'}
                    </TableCell>
                    <TableCell>
                      <Button
                        variant="outline"
                        size="sm"
                        type="button"
                        onClick={() => setRevokeTarget(session)}
                        disabled={pending}
                      >
                        Revoke
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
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
    </Stack>
  );
}
