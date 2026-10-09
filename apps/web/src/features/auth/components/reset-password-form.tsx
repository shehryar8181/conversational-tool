'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

import { Banner } from '../../../components/feedback/banner';
import { PasswordField } from '../../../components/forms/password-field';
import { authClient } from '../../../lib/auth/auth-client';
import { WEB_PASSWORD_POLICY } from '../../../lib/config/public-config';
import { routes } from '../../../lib/routes/routes';
import { resetPasswordFormSchema } from '../../account/schemas/account-schemas';

export function ResetPasswordForm({ token }: { token: string | null }) {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [pending, setPending] = useState(false);

  if (!token) {
    return (
      <div className="card stack">
        <h1 className="page-title">Invalid reset link</h1>
        <Banner tone="error">This password reset link is missing or invalid.</Banner>
        <a href={routes.forgotPassword}>Request a new reset link</a>
      </div>
    );
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const parsed = resetPasswordFormSchema.safeParse({ password, confirmPassword });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        next[String(issue.path[0] ?? 'form')] = issue.message;
      }
      setFieldErrors(next);
      return;
    }
    setFieldErrors({});
    setPending(true);
    try {
      const result = await authClient.resetPassword({
        newPassword: parsed.data.password,
        token: token!,
      });
      if (result.error) {
        setError(result.error.message || 'This reset link is invalid or has expired.');
        return;
      }
      setSuccess(true);
      setTimeout(() => router.replace(routes.login), 1200);
    } catch {
      setError('Unable to reach the authentication service.');
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="stack card" onSubmit={onSubmit} noValidate>
      <h1 className="page-title">Choose a new password</h1>
      <p className="muted" style={{ margin: 0 }}>
        Use {WEB_PASSWORD_POLICY.minLength}–{WEB_PASSWORD_POLICY.maxLength} characters.
      </p>
      {error ? <Banner tone="error">{error}</Banner> : null}
      {success ? <Banner tone="success">Password updated. Redirecting to sign in…</Banner> : null}
      <PasswordField
        label="New password"
        name="password"
        autoComplete="new-password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        error={fieldErrors.password}
        required
      />
      <PasswordField
        label="Confirm new password"
        name="confirmPassword"
        autoComplete="new-password"
        value={confirmPassword}
        onChange={(event) => setConfirmPassword(event.target.value)}
        error={fieldErrors.confirmPassword}
        required
      />
      <button className="btn" type="submit" disabled={pending || success}>
        {pending ? 'Updating…' : 'Update password'}
      </button>
    </form>
  );
}
