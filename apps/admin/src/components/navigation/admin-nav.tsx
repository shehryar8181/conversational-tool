'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';

import { Badge, Button, cn } from '@project/ui';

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
    <aside
      className="flex flex-col gap-4 border-b border-border bg-card p-4 md:min-h-screen md:border-r md:border-b-0"
      aria-label="Administration"
    >
      <div className="space-y-2">
        <strong className="text-foreground">Internal Admin</strong>
        {email ? <p className="text-sm text-muted-foreground">{email}</p> : null}
        {role ? <Badge variant="secondary">{role}</Badge> : null}
      </div>
      <nav className="flex flex-col gap-1" aria-label="Admin sections">
        <Link
          href={routes.admin}
          aria-current={pathname === routes.admin ? 'page' : undefined}
          className={cn(
            'rounded-md px-3 py-2 text-sm text-foreground no-underline hover:bg-accent',
            pathname === routes.admin && 'bg-accent font-semibold',
          )}
        >
          Overview
        </Link>
        <Link
          href={routes.users}
          aria-current={pathname?.startsWith(routes.users) ? 'page' : undefined}
          className={cn(
            'rounded-md px-3 py-2 text-sm text-foreground no-underline hover:bg-accent',
            pathname?.startsWith(routes.users) && 'bg-accent font-semibold',
          )}
        >
          Users
        </Link>
        <Link
          href={routes.analytics}
          aria-current={pathname === routes.analytics ? 'page' : undefined}
          className={cn(
            'rounded-md px-3 py-2 text-sm text-foreground no-underline hover:bg-accent',
            pathname === routes.analytics && 'bg-accent font-semibold',
          )}
        >
          AI analytics
        </Link>
        <Link
          href={routes.productAnalytics}
          aria-current={pathname?.startsWith(routes.productAnalytics) ? 'page' : undefined}
          className={cn(
            'rounded-md px-3 py-2 text-sm text-foreground no-underline hover:bg-accent',
            pathname?.startsWith(routes.productAnalytics) && 'bg-accent font-semibold',
          )}
        >
          Product analytics
        </Link>
        <Link
          href={routes.audit}
          aria-current={pathname?.startsWith(routes.audit) ? 'page' : undefined}
          className={cn(
            'rounded-md px-3 py-2 text-sm text-foreground no-underline hover:bg-accent',
            pathname?.startsWith(routes.audit) && 'bg-accent font-semibold',
          )}
        >
          Audit
        </Link>
        <Link
          href={routes.prompts}
          aria-current={pathname?.startsWith(routes.prompts) ? 'page' : undefined}
          className={cn(
            'rounded-md px-3 py-2 text-sm text-foreground no-underline hover:bg-accent',
            pathname?.startsWith(routes.prompts) && 'bg-accent font-semibold',
          )}
        >
          Prompts
        </Link>
        <Link
          href={routes.models}
          aria-current={pathname?.startsWith(routes.models) ? 'page' : undefined}
          className={cn(
            'rounded-md px-3 py-2 text-sm text-foreground no-underline hover:bg-accent',
            pathname?.startsWith(routes.models) && 'bg-accent font-semibold',
          )}
        >
          Models
        </Link>
      </nav>
      <div className="mt-auto flex flex-col gap-2">
        {error ? <Banner tone="error">{error}</Banner> : null}
        <Button type="button" variant="outline" onClick={onSignOut} disabled={pending}>
          {pending ? 'Signing out…' : 'Sign out'}
        </Button>
      </div>
    </aside>
  );
}
