'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { ShieldX } from 'lucide-react';

import { Button } from '@project/ui';

import { Banner } from '../../../components/feedback/banner';
import { PublicPanel } from '../../../components/layout/public-panel';
import { authClient } from '../../../lib/auth/auth-client';
import { routes } from '../../../lib/routes/routes';

export function AccessDeniedPanel() {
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
    <PublicPanel icon={ShieldX} tone="danger" eyebrow="Restricted area" title="Access denied">
      <Banner tone="error">
        This account is not authorized to access the internal administration system.
      </Banner>
      <p className="text-sm leading-relaxed text-muted-foreground">
        A valid customer session is not sufficient. Administrative access requires an active
        server-side grant. Contact an operator if you believe this is a mistake.
      </p>
      {error ? <Banner tone="error">{error}</Banner> : null}
      <Button type="button" onClick={onSignOut} disabled={pending}>
        {pending ? 'Signing out…' : 'Sign out'}
      </Button>
    </PublicPanel>
  );
}
