'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';

import { Banner } from '../feedback/banner';
import { authClient } from '../../lib/auth/auth-client';
import { routes } from '../../lib/routes/routes';

const links = [
  { href: routes.app, label: 'Dashboard' },
  { href: routes.account, label: 'Account' },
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
    <aside className="app-nav" data-collapsed={collapsed ? 'true' : 'false'}>
      <p className="app-nav-brand">Customer app</p>
      {email ? (
        <p className="muted" style={{ marginTop: 0 }}>
          {email}
        </p>
      ) : null}
      <button
        type="button"
        className="btn btn-secondary mobile-nav-toggle"
        aria-expanded={!collapsed}
        onClick={() => setCollapsed((value) => !value)}
      >
        Menu
      </button>
      <nav className="app-nav-links stack" aria-label="Application">
        {links.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            data-active={pathname === link.href ? 'true' : 'false'}
          >
            {link.label}
          </Link>
        ))}
        <button className="btn btn-secondary" type="button" onClick={onSignOut} disabled={pending}>
          {pending ? 'Signing out…' : 'Sign out'}
        </button>
        {error ? <Banner tone="error">{error}</Banner> : null}
      </nav>
    </aside>
  );
}
