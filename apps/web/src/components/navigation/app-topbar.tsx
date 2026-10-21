'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronRight, LogOut, Menu } from 'lucide-react';

import { CueMark } from '../../brand/cue-mark';
import { PRODUCT_NAME } from '../../features/marketing/content/product-claims';
import { routes } from '../../lib/routes/routes';
import { findActiveNavItem } from './app-nav-items';
import { ThemeToggle } from './theme-toggle';
import { useSignOut } from './use-sign-out';

export function AppTopbar({
  drawerOpen,
  onOpenDrawer,
}: {
  readonly drawerOpen: boolean;
  readonly onOpenDrawer: () => void;
}) {
  const pathname = usePathname();
  const { signOut, pending } = useSignOut();
  const current = findActiveNavItem(pathname);

  return (
    <header className="app-topbar">
      <button
        type="button"
        className="inline-flex h-9 items-center gap-2 rounded-[0.625rem] border border-[var(--surface-border)] bg-[var(--surface)] px-3 text-sm font-medium text-foreground lg:hidden"
        aria-expanded={drawerOpen}
        aria-controls="app-sidebar"
        onClick={onOpenDrawer}
      >
        <Menu className="size-4" aria-hidden="true" />
        Menu
      </button>

      <CueMark className="size-7 lg:hidden" />

      <nav aria-label="Breadcrumb" className="min-w-0 flex-1">
        <ol className="m-0 flex list-none items-center gap-1.5 p-0 text-[13px]">
          <li className="hidden sm:block">
            <Link
              href={routes.app}
              className="text-muted-foreground no-underline hover:text-foreground hover:no-underline"
            >
              {PRODUCT_NAME}
            </Link>
          </li>
          {current ? (
            <>
              <li aria-hidden="true" className="hidden text-muted-foreground/60 sm:block">
                <ChevronRight className="size-3.5" />
              </li>
              <li className="truncate font-medium text-foreground" aria-current="page">
                {current.label}
              </li>
            </>
          ) : null}
        </ol>
      </nav>

      <span className="hidden items-center gap-1.5 rounded-full border border-[var(--surface-border)] px-2.5 py-1 text-[11.5px] text-muted-foreground md:inline-flex">
        <span className="size-1.5 rounded-full bg-[var(--success)] shadow-[0_0_0_3px_color-mix(in_oklab,var(--success)_25%,transparent)]" />
        Signed in
      </span>

      <ThemeToggle />

      {/* Hide while the mobile drawer is open so Sign out is not duplicated with AppNav. */}
      {!drawerOpen ? (
        <button
          type="button"
          className="cue-icon-btn lg:hidden"
          onClick={() => void signOut()}
          disabled={pending}
          aria-label={pending ? 'Signing out…' : 'Sign out'}
          title="Sign out"
        >
          <LogOut aria-hidden="true" />
        </button>
      ) : null}
    </header>
  );
}
