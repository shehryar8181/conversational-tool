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
import { WEB_PASSWORD_POLICY } from '../../../lib/config/public-config';
import { useClientHydrated } from '../../../lib/hooks/use-client-hydrated';
import { routes } from '../../../lib/routes/routes';
import { resolveSafeReturnPath } from '../../../lib/routes/safe-return-url';
import { registerFormSchema } from '../../account/schemas/account-schemas';

export function RegisterForm({ returnPath }: { returnPath?: string | null }) {
  const router = useRouter();
  const hydrated = useClientHydrated();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const parsed = registerFormSchema.safeParse({ name, email, password, confirmPassword });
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
      const result = await authClient.signUp.email({
        name: parsed.data.name,
        email: parsed.data.email,
        password: parsed.data.password,
      });
      if (result.error) {
        setError(result.error.message || 'Unable to create the account.');
        setConfirmPassword('');
        return;
      }
      router.replace(resolveSafeReturnPath(returnPath));
      router.refresh();
    } catch {
      setError('Unable to reach the authentication service.');
      setConfirmPassword('');
    } finally {
      setPending(false);
    }
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle className="text-2xl tracking-tight">Create your Cue account</CardTitle>
        <CardDescription>
          Passwords must be {WEB_PASSWORD_POLICY.minLength}–{WEB_PASSWORD_POLICY.maxLength}{' '}
          characters.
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
              label="Display name"
              name="name"
              autoComplete="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              error={fieldErrors.name}
              required
            />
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
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              error={fieldErrors.password}
              required
            />
            <PasswordField
              label="Confirm password"
              name="confirmPassword"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              error={fieldErrors.confirmPassword}
              required
            />
            <Button type="submit" disabled={pending || !hydrated} className="w-full">
              {pending ? 'Creating account…' : 'Create account'}
            </Button>
            <p className="text-sm text-muted-foreground">
              Already have an account? <a href={routes.login}>Sign in</a>
            </p>
          </Stack>
        </form>
      </CardContent>
    </Card>
  );
}
