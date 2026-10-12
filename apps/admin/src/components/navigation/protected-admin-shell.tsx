'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';

import {
  fetchAdminMe,
  type AdminMeData,
} from '../../features/administration/services/admin-me-service';
import { AdminMeProvider } from '../../features/administration/state/admin-me-context';
import { ApiClientError } from '../../lib/api/api-error';
import { useSession } from '../../lib/auth/auth-client';
import { routes } from '../../lib/routes/routes';
import { withReturnPath } from '../../lib/routes/safe-return-url';
import { LoadingState } from '../feedback/loading-state';
import { AdminNav } from './admin-nav';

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
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-6">
        <LoadingState label="Verifying administrative access…" />
      </div>
    );
  }

  if (authz.status !== 'ready') {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-6">
        <LoadingState label="Redirecting…" />
      </div>
    );
  }

  return (
    <AdminMeProvider value={authz.data}>
      <div className="grid min-h-screen md:grid-cols-[240px_1fr]">
        <AdminNav email={authz.data.user.email} role={authz.data.admin.role} />
        <main className="min-w-0 p-6 md:p-7">{children}</main>
      </div>
    </AdminMeProvider>
  );
}
