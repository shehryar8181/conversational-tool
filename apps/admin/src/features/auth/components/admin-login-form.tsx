'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { z } from 'zod';

import { ArrowRight, Lock } from 'lucide-react';

import { Button, Stack } from '@project/ui';

import { CueMark } from '../../../brand/cue-mark';
import { Banner } from '../../../components/feedback/banner';
import { FormField } from '../../../components/forms/form-field';
import { PasswordField } from '../../../components/forms/password-field';
import { authClient } from '../../../lib/auth/auth-client';
import { ADMIN_PASSWORD_POLICY } from '../../../lib/config/public-config';
import { useClientHydrated } from '../../../lib/hooks/use-client-hydrated';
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
  const hydrated = useClientHydrated();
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
    <div className="cue-rise w-full max-w-[25rem]">
      <CueMark className="mb-8 size-11 drop-shadow-[0_12px_28px_rgba(109,91,255,0.5)] lg:hidden" />
      <p className="cue-eyebrow mb-2">Administrator access</p>
      <h1 className="text-[2rem] leading-tight font-semibold tracking-[-0.04em] text-foreground">
        Welcome back
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        Sign in with an existing account that has an active administrative grant. Customer accounts
        without admin authorization cannot access this application.
      </p>

      <form
        onSubmit={onSubmit}
        noValidate
        method="post"
        action="#"
        data-hydrated={hydrated ? 'true' : 'false'}
        className="mt-8"
      >
        <Stack gap="md">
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
          <Button type="submit" disabled={pending || !hydrated} className="mt-1 h-11 w-full">
            {pending ? 'Signing in…' : 'Sign in'}
            {pending ? null : <ArrowRight aria-hidden="true" />}
          </Button>
        </Stack>
      </form>

      <p className="mt-8 flex items-start gap-2 border-t border-[var(--surface-border)] pt-5 text-xs leading-relaxed text-muted-foreground">
        <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        Sessions are validated by the central API and every administrative action is audited.
      </p>
    </div>
  );
}
