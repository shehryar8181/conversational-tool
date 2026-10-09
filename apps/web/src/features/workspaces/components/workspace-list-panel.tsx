'use client';

import { useCallback, useEffect, useState } from 'react';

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
      <div className="stack">
        <PageHeader title="Workspaces" />
        <Banner tone="error">{error}</Banner>
        <button className="btn btn-secondary" type="button" onClick={() => void load()}>
          Retry
        </button>
      </div>
    );
  }

  if (!items || items.length === 0) {
    return (
      <div className="stack">
        <PageHeader title="Workspaces" />
        <EmptyState title="No workspaces yet">
          Your personal workspace is provisioned by the backend after onboarding. If this persists,
          try reloading or contact support.
        </EmptyState>
      </div>
    );
  }

  return (
    <div className="stack">
      <PageHeader
        title="Workspaces"
        subtitle="Memberships for your account. Team invitations are not available in this milestone."
      />
      <div className="card">
        <table className="table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Type</th>
              <th>Role</th>
              <th>Created</th>
            </tr>
          </thead>
          <tbody>
            {items.map((workspace) => (
              <tr key={workspace.workspaceId}>
                <td>
                  <strong>{workspace.name}</strong>
                  <div className="muted">{workspace.slug}</div>
                </td>
                <td>
                  <StatusLabel tone={workspace.type === 'PERSONAL' ? 'ok' : 'neutral'}>
                    {workspace.type}
                  </StatusLabel>
                </td>
                <td>{workspace.role}</td>
                <td>{new Date(workspace.createdAt).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
