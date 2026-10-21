'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { ChevronRight, LogOut, Menu, Moon, Sun } from 'lucide-react';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
  useTheme,
} from '@project/ui';

import { CueMark } from '../../brand/cue-mark';
import { routes } from '../../lib/routes/routes';
import { AdminNav, type AdminNavProps } from './admin-nav';
import { initialsFor, resolveBreadcrumbs } from './nav-items';
import { useAdminSignOut } from './use-admin-sign-out';

export function AdminTopbar({ email, displayName, role }: Omit<AdminNavProps, 'onNavigate'>) {
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { resolvedTheme, setTheme } = useTheme();
  const { signOut, pending } = useAdminSignOut();
  const { section, detail } = resolveBreadcrumbs(pathname);
  const nextTheme = resolvedTheme === 'dark' ? 'light' : 'dark';

  return (
    <header className="admin-topbar">
      <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
        <SheetTrigger asChild>
          <button type="button" className="admin-icon-btn lg:hidden" aria-label="Open navigation">
            <Menu aria-hidden="true" />
          </button>
        </SheetTrigger>
        {/* Mount drawer nav only while open so closed Sheet content cannot
            compete with the desktop sidebar for the same link names. */}
        {drawerOpen ? (
          <SheetContent side="left" className="w-72 gap-0 p-0 sm:max-w-72">
            <SheetTitle className="sr-only">Navigation</SheetTitle>
            <SheetDescription className="sr-only">Console sections</SheetDescription>
            <AdminNav
              email={email}
              displayName={displayName}
              role={role}
              onNavigate={() => setDrawerOpen(false)}
            />
          </SheetContent>
        ) : null}
      </Sheet>

      <CueMark className="size-7 lg:hidden" />

      <nav aria-label="Breadcrumb" className="min-w-0 flex-1">
        <ol className="m-0 flex list-none items-center gap-1.5 p-0 text-[13px]">
          <li className="hidden text-muted-foreground sm:block">Console</li>
          {section ? (
            <>
              <li aria-hidden="true" className="hidden text-muted-foreground/60 sm:block">
                <ChevronRight className="size-3.5" />
              </li>
              <li className="min-w-0 truncate">
                {detail ? (
                  <Link
                    href={section.href}
                    className="text-muted-foreground no-underline hover:text-foreground hover:no-underline"
                  >
                    {section.label}
                  </Link>
                ) : (
                  <span className="font-medium text-foreground" aria-current="page">
                    {section.label}
                  </span>
                )}
              </li>
            </>
          ) : null}
          {detail ? (
            <>
              <li aria-hidden="true" className="text-muted-foreground/60">
                <ChevronRight className="size-3.5" />
              </li>
              <li className="truncate font-medium text-foreground" aria-current="page">
                {detail}
              </li>
            </>
          ) : null}
        </ol>
      </nav>

      <span className="hidden items-center gap-1.5 rounded-full border border-[var(--surface-border)] px-2.5 py-1 text-[11.5px] text-muted-foreground md:inline-flex">
        <span className="size-1.5 rounded-full bg-[var(--success)] shadow-[0_0_0_3px_color-mix(in_oklab,var(--success)_25%,transparent)]" />
        Secure session
      </span>

      <button
        type="button"
        className="admin-icon-btn"
        onClick={() => setTheme(nextTheme)}
        aria-label={`Switch to ${nextTheme} theme`}
        title={`Switch to ${nextTheme} theme`}
      >
        {resolvedTheme === 'dark' ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
      </button>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="admin-avatar cursor-pointer border-0 transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring)]"
            aria-label="Account menu"
          >
            <span>{initialsFor(displayName, email)}</span>
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuLabel className="flex flex-col gap-0.5">
            <span className="truncate text-sm font-medium">
              {displayName?.trim() || 'Administrator'}
            </span>
            {email ? (
              <span className="truncate text-xs font-normal text-muted-foreground">{email}</span>
            ) : null}
            {role ? (
              <span className="mt-1 w-fit rounded-full bg-[color-mix(in_oklab,var(--primary)_14%,transparent)] px-2 py-0.5 font-mono text-[10.5px] font-normal">
                {role}
              </span>
            ) : null}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link href={routes.admin} className="text-foreground no-underline hover:no-underline">
              Overview
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem disabled={pending} onSelect={() => void signOut()}>
            <LogOut aria-hidden="true" />
            {pending ? 'Signing out…' : 'Sign out'}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}
