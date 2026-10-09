'use client';

import { useEffect, useState } from 'react';

import { Banner } from '../../../components/feedback/banner';
import { LoadingState } from '../../../components/feedback/loading-state';
import { fetchAdminMe, type AdminMeData } from '../../administration/services/admin-me-service';
import { ApiClientError, toUserFacingApiMessage } from '../../../lib/api/api-error';

export function AdminDashboard() {
  const [data, setData] = useState<AdminMeData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const me = await fetchAdminMe(undefined, controller.signal);
        setData(me);
        setError(null);
      } catch (err) {
        if (controller.signal.aborted) {
          return;
        }
        if (err instanceof ApiClientError) {
          setError(toUserFacingApiMessage(err));
        } else {
          setError('Unable to load administrator identity.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    })();
    return () => controller.abort();
  }, []);

  if (loading) {
    return <LoadingState label="Loading administrator identity…" />;
  }

  if (error || !data) {
    return <Banner tone="error">{error ?? 'Unable to load administrator identity.'}</Banner>;
  }

  return (
    <div className="stack">
      <header className="stack" style={{ gap: '0.35rem' }}>
        <h1 className="page-title">Administration overview</h1>
        <p className="muted" style={{ margin: 0 }}>
          Verified administrative identity for this session. Operational modules will appear in
          later milestones.
        </p>
      </header>

      <section className="card stack" aria-labelledby="identity-heading">
        <h2 id="identity-heading" style={{ margin: 0, fontSize: '1.1rem' }}>
          Identity
        </h2>
        <dl className="definition-list">
          <dt>Display name</dt>
          <dd>{data.user.displayName || '—'}</dd>
          <dt>Email</dt>
          <dd>{data.user.email}</dd>
          <dt>Role</dt>
          <dd>
            <span className="status-pill" data-tone="ok">
              {data.admin.role}
            </span>
          </dd>
          <dt>Status</dt>
          <dd>
            <span className="status-pill" data-tone="ok">
              {data.admin.status}
            </span>
          </dd>
        </dl>
      </section>

      <section className="card stack" aria-labelledby="permissions-heading">
        <h2 id="permissions-heading" style={{ margin: 0, fontSize: '1.1rem' }}>
          Permissions
        </h2>
        <p className="muted" style={{ margin: 0 }}>
          Resolved server-side from the administrative role. Client state cannot elevate these
          values.
        </p>
        <ul className="permission-list">
          {data.admin.permissions.map((permission) => (
            <li key={permission}>{permission}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
