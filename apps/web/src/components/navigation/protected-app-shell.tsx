'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';

import { LoadingState } from '../feedback/loading-state';
import { useSession } from '../../lib/auth/auth-client';
import { routes } from '../../lib/routes/routes';
import { withReturnPath } from '../../lib/routes/safe-return-url';
import { AppNav } from './app-nav';

export function ProtectedAppShell({ children }: { children: ReactNode }) {
  const { data, isPending, error } = useSession();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (isPending) {
      return;
    }
    if (!data?.session) {
      router.replace(withReturnPath(routes.login, pathname || routes.app));
    }
  }, [data?.session, isPending, pathname, router]);

  if (isPending) {
    return (
      <div className="page-shell">
        <LoadingState label="Checking your session…" />
      </div>
    );
  }

  if (!data?.session) {
    return (
      <div className="page-shell">
        <LoadingState label="Redirecting to sign in…" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="page-shell">
        <LoadingState label="Unable to verify your session." />
      </div>
    );
  }

  return (
    <div className="app-frame">
      <AppNav email={data.user?.email} />
      <main>{children}</main>
    </div>
  );
}
