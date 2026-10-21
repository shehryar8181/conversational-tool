'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { authClient } from '../../lib/auth/auth-client';
import { routes } from '../../lib/routes/routes';

const SIGN_OUT_FAILED = 'Sign-out failed. Your session may still be active.';

export function useAdminSignOut() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function signOut() {
    if (pending) {
      return;
    }
    setPending(true);
    setError(null);
    try {
      const result = await authClient.signOut();
      if (result.error) {
        setError(result.error.message || SIGN_OUT_FAILED);
        return;
      }
      router.replace(routes.login);
      router.refresh();
    } catch {
      setError(SIGN_OUT_FAILED);
    } finally {
      setPending(false);
    }
  }

  return { signOut, pending, error };
}
