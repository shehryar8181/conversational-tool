'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';

import { Banner } from '../feedback/banner';
import { authClient } from '../../lib/auth/auth-client';
import { routes } from '../../lib/routes/routes';

export function AdminNav({ email, role }: { email?: string | null; role?: string | null }) {
  const pathname = usePathname();
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSignOut() {
    if (pending) {
      return;
    }
    setPending(true);
    setError(null);
    try {
      const result = await authClient.signOut();
      if (result.error) {
        setError(result.error.message || 'Sign-out failed. Your session may still be active.');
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
    <aside className="app-nav" aria-label="Administration">
      <div>
        <strong>Internal Admin</strong>
        {email ? <p className="muted">{email}</p> : null}
        {role ? (
          <p className="muted" style={{ marginTop: 0 }}>
            Role: {role}
          </p>
        ) : null}
      </div>
      <nav className="stack" aria-label="Admin sections">
        <Link href={routes.admin} aria-current={pathname === routes.admin ? 'page' : undefined}>
          Overview
        </Link>
      </nav>
      <div className="nav-footer stack">
        {error ? <Banner tone="error">{error}</Banner> : null}
        <button type="button" className="btn btn-secondary" onClick={onSignOut} disabled={pending}>
          {pending ? 'Signing out…' : 'Sign out'}
        </button>
      </div>
    </aside>
  );
}
