'use client';

import { Building2 } from 'lucide-react';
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
import { EmptyState } from '../../../components/feedback/empty-state';
import { LoadingState } from '../../../components/feedback/loading-state';
import { PageHeader } from '../../../components/layout/page-header';
import { StatusLabel } from '../../../components/layout/status-label';
import { toUserFacingApiMessage } from '../../../lib/api/api-error';
import { workspaceService } from '../services/workspace-service';
import type { WorkspaceMembership } from '../types/workspace';

export function WorkspaceListPanel() {
  const [items, setItems] = useState<WorkspaceMembership[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      setItems(await workspaceService.listMemberships(signal));
    } catch (err) {
      if (signal?.aborted || (err instanceof Error && err.name === 'AbortError')) {
        return;
      }
      setError(toUserFacingApiMessage(err));
      setItems(null);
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
    return <LoadingState label="Loading workspaces…" />;
  }

  if (error) {
    return (
      <Stack gap="md">
        <PageHeader icon={Building2} eyebrow="Connections" title="Workspaces" />
        <Banner tone="error">{error}</Banner>
        <Button variant="outline" type="button" onClick={() => void load()}>
          Retry
        </Button>
      </Stack>
    );
  }

  if (!items || items.length === 0) {
    return (
      <Stack gap="md">
        <PageHeader icon={Building2} eyebrow="Connections" title="Workspaces" />
        <EmptyState title="No workspaces yet">
          Your personal workspace is provisioned by the backend after onboarding. If this persists,
          try reloading or contact support.
        </EmptyState>
      </Stack>
    );
  }

  return (
    <Stack gap="md">
      <PageHeader
        icon={Building2}
        eyebrow="Connections"
        title="Workspaces"
        subtitle="Memberships for your account. Team invitations are not available in this milestone."
      />
      <Card>
        <CardContent className="pt-6">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Created</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((workspace) => (
                <TableRow key={workspace.workspaceId}>
                  <TableCell>
                    <strong>{workspace.name}</strong>
                    <div className="text-sm text-muted-foreground">{workspace.slug}</div>
                  </TableCell>
                  <TableCell>
                    <StatusLabel tone={workspace.type === 'PERSONAL' ? 'ok' : 'neutral'}>
                      {workspace.type}
                    </StatusLabel>
                  </TableCell>
                  <TableCell>{workspace.role}</TableCell>
                  <TableCell>{new Date(workspace.createdAt).toLocaleString()}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </Stack>
  );
}
