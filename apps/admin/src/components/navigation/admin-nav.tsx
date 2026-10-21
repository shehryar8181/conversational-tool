'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LogOut } from 'lucide-react';

import { BRAND } from '../../brand/brand';
import { CueMark } from '../../brand/cue-mark';
import { routes } from '../../lib/routes/routes';
import { Banner } from '../feedback/banner';
import { ADMIN_NAV, initialsFor, isNavItemActive } from './nav-items';
import { useAdminSignOut } from './use-admin-sign-out';

export interface AdminNavProps {
  readonly email?: string | null;
  readonly displayName?: string | null;
  readonly role?: string | null;
  /** Called after a link is chosen (used to close the mobile drawer). */
  readonly onNavigate?: () => void;
}

export function AdminNav({ email, displayName, role, onNavigate }: AdminNavProps) {
  const pathname = usePathname();
  const { signOut, pending, error } = useAdminSignOut();

  return (
    <div className="flex h-full min-h-0 flex-col">
      <Link
        href={routes.admin}
        onClick={onNavigate}
        className="flex items-center gap-3 px-5 pt-5 pb-6 text-foreground no-underline hover:no-underline"
      >
        <CueMark className="size-9 drop-shadow-[0_8px_18px_rgba(109,91,255,0.45)]" />
        <span className="flex min-w-0 flex-col leading-tight">
          <span className="text-[17px] font-semibold tracking-[-0.03em]">{BRAND.name}</span>
          <span className="text-[11px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
            Console
          </span>
        </span>
      </Link>

      <nav className="min-h-0 flex-1 overflow-y-auto px-3 pb-4" aria-label="Admin sections">
        {ADMIN_NAV.map((group) => (
          <div key={group.label} className="admin-nav-group">
            <p className="admin-nav-group__label">{group.label}</p>
            <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
              {group.items.map((item) => {
                const active = isNavItemActive(item, pathname);
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={active ? 'page' : undefined}
                      className="admin-nav-item"
                    >
                      <Icon aria-hidden="true" />
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="space-y-2 border-t border-[var(--surface-border)] p-3">
        {error ? <Banner tone="error">{error}</Banner> : null}
        <div className="cue-surface flex items-center gap-3 p-2.5 shadow-none">
          <span className="admin-avatar" aria-hidden="true">
            <span>{initialsFor(displayName, email)}</span>
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-medium text-foreground">
              {displayName?.trim() || email || 'Administrator'}
            </p>
            {role ? (
              <p className="truncate font-mono text-[10.5px] tracking-wide text-muted-foreground">
                {role}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            className="admin-icon-btn size-8"
            onClick={() => void signOut()}
            disabled={pending}
            aria-label={pending ? 'Signing out…' : 'Sign out'}
            title="Sign out"
          >
            <LogOut aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
