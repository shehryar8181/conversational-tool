import { useState, type FormEvent } from 'react';
import { ArrowRight, AudioLines, ScanEye, Sparkles } from 'lucide-react';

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

import { BRAND } from '../../../brand/brand.js';
import { CueMark } from '../../../brand/cue-mark.js';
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
    <div className="cue-rise flex flex-col items-center pt-3 pb-1">
      <div className="cue-halo cue-float mb-4">
        <CueMark className="size-14" />
      </div>
      <h1 className="text-[22px] font-semibold tracking-[-0.03em] text-foreground">
        Welcome to <span className="cue-gradient-text">{BRAND.name}</span>
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">{BRAND.tagline}</p>
      <ul className="mt-3 flex flex-wrap justify-center gap-1.5" aria-label="Highlights">
        <li className="cue-chip">
          <AudioLines aria-hidden="true" />
          Live transcript
        </li>
        <li className="cue-chip">
          <Sparkles aria-hidden="true" />
          Instant answers
        </li>
        <li className="cue-chip">
          <ScanEye aria-hidden="true" />
          Screen insight
        </li>
      </ul>

      <Card className="mt-5 w-full">
        <CardHeader>
          <CardTitle className="text-base">Sign in</CardTitle>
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

              <FormField
                id="desktop-sign-in-email"
                label="Email"
                error={fieldErrors.email}
                required
              >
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

              <Button type="submit" disabled={pending} className="h-10 w-full">
                {pending ? 'Signing in…' : 'Sign in'}
                {pending ? null : <ArrowRight aria-hidden="true" />}
              </Button>

              <p className="text-center text-[11px] leading-relaxed text-muted-foreground">
                Account creation, password recovery, and email verification are hosted on the
                customer web app.
              </p>

              <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs">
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
    </div>
  );
}
