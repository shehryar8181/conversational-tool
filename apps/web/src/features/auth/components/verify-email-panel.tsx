'use client';

import { useState } from 'react';

import { Banner } from '../../../components/feedback/banner';
import { LoadingState } from '../../../components/feedback/loading-state';
import { authClient, useSession } from '../../../lib/auth/auth-client';
import { routes } from '../../../lib/routes/routes';

export function VerifyEmailPanel() {
  const { data, isPending } = useSession();
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (isPending) {
    return <LoadingState label="Checking verification status…" />;
  }

  const verified = Boolean(data?.user?.emailVerified);

  async function onResend() {
    if (!data?.user?.email) {
      setError('Sign in to resend a verification email.');
      return;
    }
    setPending(true);
    setError(null);
    setMessage(null);
    try {
      const result = await authClient.sendVerificationEmail({
        email: data.user.email,
        callbackURL: `${window.location.origin}${routes.app}`,
      });
      if (result.error) {
        const text = result.error.message || 'Unable to send verification email.';
        if (/email delivery|unavailable/i.test(text)) {
          setError('Email delivery is not available in this environment.');
        } else {
          setError(text);
        }
        return;
      }
      setMessage('If delivery is enabled, a verification email was sent.');
    } catch {
      setError('Unable to reach the authentication service.');
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="card stack">
      <h1 className="page-title">Email verification</h1>
      {verified ? (
        <Banner tone="success">Your email is verified.</Banner>
      ) : (
        <Banner tone="info">
          Your email is not verified yet. Local development may have verification disabled.
        </Banner>
      )}
      {error ? <Banner tone="error">{error}</Banner> : null}
      {message ? <Banner tone="success">{message}</Banner> : null}
      {!verified ? (
        <button className="btn" type="button" onClick={() => void onResend()} disabled={pending}>
          {pending ? 'Sending…' : 'Resend verification email'}
        </button>
      ) : (
        <a className="btn" href={routes.app}>
          Continue to application
        </a>
      )}
    </div>
  );
}
