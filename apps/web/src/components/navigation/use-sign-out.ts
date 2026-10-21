'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { authClient } from '../../lib/auth/auth-client';
import { routes } from '../../lib/routes/routes';

export function useSignOut() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function signOut() {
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

  return { signOut, pending, error };
}
