'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';

import {
  fetchAdminMe,
  type AdminMeData,
} from '../../features/administration/services/admin-me-service';
import { CueMark } from '../../brand/cue-mark';
import { AdminMeProvider } from '../../features/administration/state/admin-me-context';
import { ApiClientError } from '../../lib/api/api-error';
import { useSession } from '../../lib/auth/auth-client';
import { routes } from '../../lib/routes/routes';
import { withReturnPath } from '../../lib/routes/safe-return-url';
import { LoadingState } from '../feedback/loading-state';
import { AdminNav } from './admin-nav';
import { AdminTopbar } from './admin-topbar';

type AuthzState =
  | { status: 'pending' }
  | { status: 'ready'; data: AdminMeData }
  | { status: 'denied' }
  | { status: 'unauthenticated' };

export function ProtectedAdminShell({ children }: { children: ReactNode }) {
  const { data: sessionData, isPending } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const [authz, setAuthz] = useState<AuthzState>({ status: 'pending' });

  useEffect(() => {
    if (isPending) {
      return;
    }
    if (!sessionData?.session) {
      setAuthz({ status: 'unauthenticated' });
      router.replace(withReturnPath(routes.login, pathname || routes.admin));
      return;
    }

    const controller = new AbortController();
    let cancelled = false;

    void (async () => {
      try {
        const me = await fetchAdminMe(undefined, controller.signal);
        if (!cancelled) {
          setAuthz({ status: 'ready', data: me });
        }
      } catch (error) {
        if (controller.signal.aborted || cancelled) {
          return;
        }
        if (error instanceof ApiClientError && error.code === 'UNAUTHENTICATED') {
          setAuthz({ status: 'unauthenticated' });
          router.replace(withReturnPath(routes.login, pathname || routes.admin));
          return;
        }
        if (error instanceof ApiClientError && error.code === 'FORBIDDEN') {
          setAuthz({ status: 'denied' });
          router.replace(routes.accessDenied);
          return;
        }
        setAuthz({ status: 'denied' });
        router.replace(routes.accessDenied);
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
    };
    // Intentionally depend on session presence, not the router object identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- router.replace is stable enough for navigation
  }, [isPending, pathname, sessionData?.session]);

  if (isPending || authz.status === 'pending') {
    return <ShellSplash label="Verifying administrative access…" />;
  }

  if (authz.status !== 'ready') {
    return <ShellSplash label="Redirecting…" />;
  }

  const identity = {
    email: authz.data.user.email,
    displayName: authz.data.user.displayName,
    role: authz.data.admin.role,
  };

  return (
    <AdminMeProvider value={authz.data}>
      <div className="cue-canvas admin-shell">
        <div className="cue-aurora" aria-hidden="true">
          <span />
        </div>
        <div className="cue-grid" aria-hidden="true" />
        <aside className="admin-sidebar" aria-label="Administration">
          <AdminNav {...identity} />
        </aside>
        <div className="flex min-w-0 flex-col">
          <AdminTopbar {...identity} />
          <main className="admin-main">{children}</main>
        </div>
      </div>
    </AdminMeProvider>
  );
}

function ShellSplash({ label }: { label: string }) {
  return (
    <div className="cue-canvas grid place-items-center">
      <div className="cue-aurora" aria-hidden="true">
        <span />
      </div>
      <div className="cue-rise flex flex-col items-center gap-5">
        <CueMark className="size-14 animate-pulse drop-shadow-[0_14px_30px_rgba(109,91,255,0.5)]" />
        <LoadingState label={label} />
      </div>
    </div>
  );
}
