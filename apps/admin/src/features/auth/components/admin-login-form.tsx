'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { z } from 'zod';

import { Banner } from '../../../components/feedback/banner';
import { FormField } from '../../../components/forms/form-field';
import { PasswordField } from '../../../components/forms/password-field';
import { ADMIN_PASSWORD_POLICY } from '../../../lib/config/public-config';
import { authClient } from '../../../lib/auth/auth-client';
import { resolveSafeReturnPath } from '../../../lib/routes/safe-return-url';

const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
  password: z
    .string()
    .min(1, 'Password is required.')
    .max(ADMIN_PASSWORD_POLICY.maxLength, 'Password is too long.'),
});

export function AdminLoginForm({ returnPath }: { returnPath?: string | null }) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        next[key] = issue.message;
      }
      setFieldErrors(next);
      return;
    }
    setFieldErrors({});
    setPending(true);
    try {
      const result = await authClient.signIn.email({
        email: parsed.data.email,
        password: parsed.data.password,
      });
      if (result.error) {
        setError(result.error.message || 'Unable to sign in with those credentials.');
        return;
      }
      router.replace(resolveSafeReturnPath(returnPath));
      router.refresh();
    } catch {
      setError('Unable to reach the authentication service.');
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="stack card" onSubmit={onSubmit} noValidate>
      <h1 className="page-title">Administrator sign in</h1>
      <p className="muted" style={{ margin: 0 }}>
        Sign in with an existing account that has an active administrative grant. Customer accounts
        without admin authorization cannot access this application.
      </p>
      {error ? <Banner tone="error">{error}</Banner> : null}
      <FormField
        label="Email"
        name="email"
        type="email"
        autoComplete="username"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        error={fieldErrors.email}
        required
      />
      <PasswordField
        label="Password"
        name="password"
        autoComplete="current-password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        error={fieldErrors.password}
        required
      />
      <button className="btn" type="submit" disabled={pending}>
        {pending ? 'Signing in…' : 'Sign in'}
      </button>
    </form>
  );
}
