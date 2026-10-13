'use client';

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
import { authClient } from '../../../lib/auth/auth-client';
import { useClientHydrated } from '../../../lib/hooks/use-client-hydrated';
import { routes } from '../../../lib/routes/routes';
import { forgotPasswordFormSchema } from '../../account/schemas/account-schemas';

export function ForgotPasswordForm() {
  const hydrated = useClientHydrated();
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
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle className="text-2xl tracking-tight">Reset password</CardTitle>
        <CardDescription>
          Enter your email. If an account exists and email delivery is enabled, you will receive
          reset instructions.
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
            {success ? (
              <Banner tone="success">
                If an account exists for that email and delivery is available, reset instructions
                were sent.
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
            <Button type="submit" disabled={pending || !hydrated} className="w-full">
              {pending ? 'Submitting…' : 'Send reset link'}
            </Button>
            <p className="text-sm text-muted-foreground">
              <a href={routes.login}>Back to sign in</a>
            </p>
          </Stack>
        </form>
      </CardContent>
    </Card>
  );
}
