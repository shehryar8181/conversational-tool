import { useState, type FormEvent } from 'react';

import {
  Alert,
  AlertDescription,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  FormField,
  Input,
  PasswordInput,
  Stack,
} from '@project/ui';

import { desktopSignInRequestSchema } from '../../../../shared/validation/auth-schemas.js';
import type {
  DesktopAuthResult,
  DesktopExternalAuthPath,
} from '../../../../shared/types/auth-types.js';

export interface SignInFormProps {
  readonly pending: boolean;
  readonly errorMessage: string | null;
  readonly onSubmit: (input: { email: string; password: string }) => Promise<DesktopAuthResult>;
  readonly onOpenExternal: (
    path: DesktopExternalAuthPath,
  ) => Promise<{ ok: boolean; message?: string }>;
}

export function SignInForm({ pending, errorMessage, onSubmit, onOpenExternal }: SignInFormProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [localError, setLocalError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) {
      return;
    }

    setLocalError(null);
    const parsed = desktopSignInRequestSchema.safeParse({ email, password });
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
    const result = await onSubmit(parsed.data);
    if (!result.ok && result.snapshot.errorMessage) {
      setLocalError(result.snapshot.errorMessage);
    }
  }

  async function handleExternal(path: DesktopExternalAuthPath) {
    const result = await onOpenExternal(path);
    if (!result.ok) {
      setLocalError(result.message ?? 'Unable to open the customer web application.');
    }
  }

  const banner = localError ?? errorMessage;

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle className="text-xl tracking-tight">Sign in</CardTitle>
        <CardDescription>
          Use your existing account. Sessions are validated by the central API.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} noValidate>
          <Stack gap="md">
            {banner ? (
              <Alert variant="destructive" role="alert">
                <AlertDescription>{banner}</AlertDescription>
              </Alert>
            ) : null}

            <FormField id="desktop-sign-in-email" label="Email" error={fieldErrors.email} required>
              <Input
                name="email"
                type="email"
                autoComplete="username"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                disabled={pending}
                required
              />
            </FormField>

            <FormField
              id="desktop-sign-in-password"
              label="Password"
              error={fieldErrors.password}
              required
            >
              <PasswordInput
                name="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                disabled={pending}
                required
              />
            </FormField>

            <Button type="submit" disabled={pending} className="w-full">
              {pending ? 'Signing in…' : 'Sign in'}
            </Button>

            <p className="text-xs text-muted-foreground">
              Account creation, password recovery, and email verification are hosted on the customer
              web app.
            </p>

            <div className="flex flex-wrap gap-2 text-xs">
              <Button
                type="button"
                variant="link"
                className="h-auto px-0"
                disabled={pending}
                onClick={() => {
                  void handleExternal('register');
                }}
              >
                Create an account
              </Button>
              <Button
                type="button"
                variant="link"
                className="h-auto px-0"
                disabled={pending}
                onClick={() => {
                  void handleExternal('forgot-password');
                }}
              >
                Forgot password?
              </Button>
              <Button
                type="button"
                variant="link"
                className="h-auto px-0"
                disabled={pending}
                onClick={() => {
                  void handleExternal('verify-email');
                }}
              >
                Verify email
              </Button>
            </div>
          </Stack>
        </form>
      </CardContent>
    </Card>
  );
}
