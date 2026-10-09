'use client';

import { useState, type FormEvent } from 'react';

import { Banner } from '../../../components/feedback/banner';
import { FormField } from '../../../components/forms/form-field';
import { authClient } from '../../../lib/auth/auth-client';
import { routes } from '../../../lib/routes/routes';
import { forgotPasswordFormSchema } from '../../account/schemas/account-schemas';

export function ForgotPasswordForm() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | undefined>();
  const [success, setSuccess] = useState(false);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(false);
    const parsed = forgotPasswordFormSchema.safeParse({ email });
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message);
      return;
    }
    setFieldError(undefined);
    setPending(true);
    try {
      const result = await authClient.requestPasswordReset({
        email: parsed.data.email,
        redirectTo: `${window.location.origin}${routes.resetPassword}`,
      });
      if (result.error) {
        const message = result.error.message || 'Unable to request a password reset.';
        if (/email delivery|unavailable/i.test(message)) {
          setError('Email delivery is not available in this environment.');
        } else {
          // Preserve privacy-preserving backend responses.
          setSuccess(true);
        }
        return;
      }
      setSuccess(true);
    } catch {
      setError('Unable to reach the authentication service.');
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="stack card" onSubmit={onSubmit} noValidate>
      <h1 className="page-title">Reset password</h1>
      <p className="muted" style={{ margin: 0 }}>
        Enter your email. If an account exists and email delivery is enabled, you will receive reset
        instructions.
      </p>
      {error ? <Banner tone="error">{error}</Banner> : null}
      {success ? (
        <Banner tone="success">
          If an account exists for that email and delivery is available, reset instructions were
          sent.
        </Banner>
      ) : null}
      <FormField
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        error={fieldError}
        required
      />
      <button className="btn" type="submit" disabled={pending}>
        {pending ? 'Submitting…' : 'Send reset link'}
      </button>
      <p className="muted" style={{ margin: 0 }}>
        <a href={routes.login}>Back to sign in</a>
      </p>
    </form>
  );
}
