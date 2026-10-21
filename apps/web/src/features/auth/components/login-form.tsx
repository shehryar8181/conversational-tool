'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Stack,
} from '@project/ui';

import { Banner } from '../../../components/feedback/banner';
import { FormField } from '../../../components/forms/form-field';
import { PasswordField } from '../../../components/forms/password-field';
import { authClient } from '../../../lib/auth/auth-client';
import { useClientHydrated } from '../../../lib/hooks/use-client-hydrated';
import { routes } from '../../../lib/routes/routes';
import { resolveSafeReturnPath } from '../../../lib/routes/safe-return-url';
import { loginFormSchema } from '../../account/schemas/account-schemas';

export function LoginForm({ returnPath }: { returnPath?: string | null }) {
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
    const parsed = loginFormSchema.safeParse({ email, password });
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
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle className="text-2xl tracking-tight">Welcome back</CardTitle>
        <CardDescription>
          Sign in to your Cue account to manage your profile, devices, and sessions.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={onSubmit}
          noValidate
          method="post"
          action="#"
          data-hydrated={hydrated ? 'true' : 'false'}
        >
          <Stack gap="md">
            {error ? <Banner tone="error">{error}</Banner> : null}
            <FormField
              label="Email"
              name="email"
              type="email"
              autoComplete="email"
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
            <Button type="submit" disabled={pending || !hydrated} className="w-full">
              {pending ? 'Signing in…' : 'Sign in'}
            </Button>
            <p className="text-sm text-muted-foreground">
              <a href={routes.forgotPassword}>Forgot password?</a>
              {' · '}
              <a href={routes.register}>Create an account</a>
            </p>
          </Stack>
        </form>
      </CardContent>
    </Card>
  );
}
