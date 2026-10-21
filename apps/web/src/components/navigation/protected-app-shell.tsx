'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';

import { CueMark } from '../../brand/cue-mark';
import { useSession } from '../../lib/auth/auth-client';
import { routes } from '../../lib/routes/routes';
import { withReturnPath } from '../../lib/routes/safe-return-url';
import { AppNav } from './app-nav';
import { AppTopbar } from './app-topbar';

function ShellSplash({ label }: { label: string }) {
  return (
    <div className="cue-canvas grid min-h-screen place-items-center px-4">
      <div className="cue-aurora" aria-hidden="true">
        <span />
      </div>
      <div className="flex flex-col items-center gap-4" role="status" aria-live="polite">
        <CueMark className="size-12 animate-pulse" />
        <p className="text-sm text-muted-foreground">{label}</p>
      </div>
    </div>
  );
}

export function ProtectedAppShell({ children }: { children: ReactNode }) {
  const { data, isPending, error } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    if (isPending) {
      return;
    }
    if (!data?.session) {
      router.replace(withReturnPath(routes.login, pathname || routes.app));
    }
  }, [data?.session, isPending, pathname, router]);

  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!drawerOpen) {
      return;
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen]);

  if (isPending) {
    return <ShellSplash label="Checking your session…" />;
  }

  if (!data?.session) {
    return <ShellSplash label="Redirecting to sign in…" />;
  }

  if (error) {
    return <ShellSplash label="Unable to verify your session." />;
  }

  return (
    <div className="cue-canvas app-shell">
      <div className="cue-aurora" aria-hidden="true">
        <span />
      </div>
      <div className="cue-grid" aria-hidden="true" />

      {/* Content precedes the sidebar in DOM order; CSS places the sidebar first on wide screens. */}
      <div className="flex min-w-0 flex-col">
        <AppTopbar drawerOpen={drawerOpen} onOpenDrawer={() => setDrawerOpen(true)} />
        <main className="app-main">{children}</main>
      </div>

      {drawerOpen ? (
        <div className="app-scrim" aria-hidden="true" onClick={() => setDrawerOpen(false)} />
      ) : null}
      <aside
        id="app-sidebar"
        className="app-sidebar lg:order-first"
        data-open={drawerOpen ? 'true' : 'false'}
      >
        <AppNav
          email={data.user?.email}
          displayName={data.user?.name}
          onClose={drawerOpen ? () => setDrawerOpen(false) : undefined}
        />
      </aside>
    </div>
  );
}
