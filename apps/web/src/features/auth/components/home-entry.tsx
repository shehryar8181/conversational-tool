'use client';

import { useSession } from '../../../lib/auth/auth-client';
import { routes } from '../../../lib/routes/routes';
import { LoadingState } from '../../../components/feedback/loading-state';

export function HomeEntry() {
  const { data, isPending } = useSession();

  if (isPending) {
    return <LoadingState label="Checking session…" />;
  }

  const signedIn = Boolean(data?.session);

  return (
    <div className="card stack">
      <h1 className="page-title">Conversational Tool</h1>
      <p className="muted" style={{ margin: 0 }}>
        Customer account portal. Sign in to manage your profile, workspace, devices, and sessions.
      </p>
      <div className="row">
        {signedIn ? (
          <a className="btn" href={routes.app}>
            Open application
          </a>
        ) : (
          <>
            <a className="btn" href={routes.login}>
              Sign in
            </a>
            <a className="btn btn-secondary" href={routes.register}>
              Create account
            </a>
          </>
        )}
      </div>
    </div>
  );
}
