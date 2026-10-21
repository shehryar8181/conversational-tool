'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LogOut, X } from 'lucide-react';

import { CueMark } from '../../brand/cue-mark';
import { PRODUCT_NAME } from '../../features/marketing/content/product-claims';
import { routes } from '../../lib/routes/routes';
import { Banner } from '../feedback/banner';
import { APP_NAV, initialsFor, isNavItemActive } from './app-nav-items';
import { useSignOut } from './use-sign-out';

export interface AppNavProps {
  readonly email?: string | null;
  readonly displayName?: string | null;
  /** Present when rendered as the mobile drawer. */
  readonly onClose?: () => void;
}

export function AppNav({ email, displayName, onClose }: AppNavProps) {
  const pathname = usePathname();
  const { signOut, pending, error } = useSignOut();

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-[3.75rem] shrink-0 items-center gap-2.5 px-5">
        <Link
          href={routes.app}
          className="flex items-center gap-2.5 text-foreground no-underline hover:no-underline"
        >
          <CueMark className="size-8" />
          <span className="text-[17px] font-semibold tracking-[-0.03em]">{PRODUCT_NAME}</span>
        </Link>
        {onClose ? (
          <button
            type="button"
            className="cue-icon-btn ml-auto lg:hidden"
            onClick={onClose}
            aria-label="Close navigation"
          >
            <X aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <nav aria-label="Application" className="flex min-h-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-3 pb-4">
          {APP_NAV.map((group) => (
            <div key={group.label} className="app-nav-group">
              <p className="app-nav-group__label">{group.label}</p>
              <ul className="m-0 grid list-none gap-0.5 p-0">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = isNavItemActive(item, pathname);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        className="app-nav-item"
                        aria-current={active ? 'page' : undefined}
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
        </div>

        <div className="shrink-0 border-t border-[var(--surface-border)] p-3">
          <div className="flex items-center gap-3 rounded-xl p-2">
            <span className="cue-avatar" aria-hidden="true">
              <span>{initialsFor(displayName, email)}</span>
            </span>
            <div className="min-w-0 flex-1 leading-tight">
              <p className="truncate text-sm font-medium text-foreground">
                {displayName?.trim() || 'Your account'}
              </p>
              {email ? <p className="truncate text-xs text-muted-foreground">{email}</p> : null}
            </div>
            <button
              type="button"
              className="cue-icon-btn"
              onClick={() => void signOut()}
              disabled={pending}
              aria-label={pending ? 'Signing out…' : 'Sign out'}
              title="Sign out"
            >
              <LogOut aria-hidden="true" />
            </button>
          </div>
          {error ? (
            <div className="mt-2">
              <Banner tone="error">{error}</Banner>
            </div>
          ) : null}
        </div>
      </nav>
    </div>
  );
}
