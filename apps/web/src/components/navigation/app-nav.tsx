'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';

import { Button, cn } from '@project/ui';

import { Banner } from '../feedback/banner';
import { authClient } from '../../lib/auth/auth-client';
import { routes } from '../../lib/routes/routes';

const links = [
  { href: routes.app, label: 'Dashboard' },
  { href: routes.account, label: 'Account' },
  { href: routes.accountSecurity, label: 'Security' },
  { href: routes.accountUsage, label: 'Usage' },
  { href: routes.accountBilling, label: 'Billing' },
  { href: routes.workspaces, label: 'Workspaces' },
  { href: routes.devices, label: 'Devices' },
  { href: routes.sessions, label: 'Sessions' },
];

export function AppNav({ email }: { email?: string | null }) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSignOut() {
    setError(null);
    setPending(true);
    try {
      const result = await authClient.signOut();
      if (result.error) {
        setError(result.error.message || 'Sign-out failed. Your session may still be active.');
        await authClient.getSession();
        return;
      }
      router.replace(routes.login);
      router.refresh();
    } catch {
      setError('Sign-out failed. Your session may still be active.');
    } finally {
      setPending(false);
    }
  }

  return (
    <aside
      className="sticky top-4 h-fit rounded-xl border border-border bg-card p-4 shadow-sm"
      data-collapsed={collapsed ? 'true' : 'false'}
    >
      <p className="mb-3 font-semibold text-foreground">Customer app</p>
      {email ? <p className="mb-3 text-sm text-muted-foreground">{email}</p> : null}
      <Button
        type="button"
        variant="outline"
        className="mb-3 md:hidden"
        aria-expanded={!collapsed}
        onClick={() => setCollapsed((value) => !value)}
      >
        Menu
      </Button>
      <nav
        className={cn('flex flex-col gap-1', collapsed && 'hidden md:flex')}
        aria-label="Application"
      >
        {links.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className={cn(
              'rounded-md px-3 py-2 text-sm text-foreground no-underline hover:bg-accent hover:text-accent-foreground',
              (pathname === link.href ||
                (link.href === routes.account &&
                  pathname?.startsWith(routes.account) &&
                  pathname !== routes.accountSecurity &&
                  pathname !== routes.accountUsage &&
                  pathname !== routes.accountBilling)) &&
                'bg-accent font-medium text-accent-foreground',
            )}
          >
            {link.label}
          </Link>
        ))}
        <Button
          className="mt-2"
          variant="outline"
          type="button"
          onClick={onSignOut}
          disabled={pending}
        >
          {pending ? 'Signing out…' : 'Sign out'}
        </Button>
        {error ? <Banner tone="error">{error}</Banner> : null}
      </nav>
    </aside>
  );
}
