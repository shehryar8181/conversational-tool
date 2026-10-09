'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Banner } from '../../../components/feedback/banner';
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
    <div className="public-shell stack">
      <div className="card stack">
        <h1 className="page-title">Access denied</h1>
        <Banner tone="error">
          This account is not authorized to access the internal administration system.
        </Banner>
        <p className="muted" style={{ margin: 0 }}>
          A valid customer session is not sufficient. Administrative access requires an active
          server-side grant. Contact an operator if you believe this is a mistake.
        </p>
        {error ? <Banner tone="error">{error}</Banner> : null}
        <button type="button" className="btn" onClick={onSignOut} disabled={pending}>
          {pending ? 'Signing out…' : 'Sign out'}
        </button>
      </div>
    </div>
  );
}
