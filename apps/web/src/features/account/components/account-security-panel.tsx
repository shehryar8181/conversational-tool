'use client';

import { ShieldCheck } from 'lucide-react';
import Link from 'next/link';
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
import { PasswordField } from '../../../components/forms/password-field';
import { PageHeader } from '../../../components/layout/page-header';
import { authClient } from '../../../lib/auth/auth-client';
import { WEB_PASSWORD_POLICY } from '../../../lib/config/public-config';
import { routes } from '../../../lib/routes/routes';

export function AccountSecurityPanel() {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSuccess(null);

    if (newPassword.length < WEB_PASSWORD_POLICY.minLength) {
      setError(`New password must be at least ${WEB_PASSWORD_POLICY.minLength} characters.`);
      return;
    }
    if (newPassword.length > WEB_PASSWORD_POLICY.maxLength) {
      setError(`New password must be at most ${WEB_PASSWORD_POLICY.maxLength} characters.`);
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New passwords do not match.');
      return;
    }

    setPending(true);
    try {
      const result = await authClient.changePassword({
        currentPassword,
        newPassword,
        revokeOtherSessions: true,
      });
      if (result.error) {
        setError(result.error.message || 'Unable to change password.');
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setSuccess('Password updated. Other sessions were revoked; this session remains signed in.');
    } catch {
      setError('Unable to change password.');
    } finally {
      setPending(false);
    }
  }

  return (
    <Stack gap="md">
      <PageHeader
        icon={ShieldCheck}
        eyebrow="Your account"
        title="Security"
        subtitle="Password and session controls for your account. Email changes are not available in this portal."
      />
      <p className="text-sm">
        <Link href={routes.account} className="underline">
          Back to account
        </Link>
      </p>

      {error ? <Banner tone="error">{error}</Banner> : null}
      {success ? <Banner tone="success">{success}</Banner> : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Change password</CardTitle>
          <CardDescription>
            Requires your current password. Other active sessions are revoked after a successful
            change (server-enforced).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={onSubmit} noValidate>
            <Stack gap="md">
              <PasswordField
                label="Current password"
                name="currentPassword"
                value={currentPassword}
                onChange={(event) => setCurrentPassword(event.target.value)}
                required
                autoComplete="current-password"
              />
              <PasswordField
                label="New password"
                name="newPassword"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                required
                autoComplete="new-password"
              />
              <p className="text-xs text-muted-foreground">
                Between {WEB_PASSWORD_POLICY.minLength} and {WEB_PASSWORD_POLICY.maxLength}{' '}
                characters.
              </p>
              <PasswordField
                label="Confirm new password"
                name="confirmPassword"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                required
                autoComplete="new-password"
              />
              <Button type="submit" disabled={pending}>
                {pending ? 'Updating…' : 'Update password'}
              </Button>
            </Stack>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Sessions &amp; devices</CardTitle>
          <CardDescription>
            Revocation uses the existing account session and device services. Tokens are never
            shown.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button variant="outline" asChild>
            <Link href={routes.sessions}>Manage sessions</Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href={routes.devices}>Manage devices</Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href={routes.forgotPassword}>Forgot password?</Link>
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Email address</CardTitle>
          <CardDescription>
            Changing your email requires a verified workflow that is not exposed in this portal. The
            address on your account remains read-only here.
          </CardDescription>
        </CardHeader>
      </Card>
    </Stack>
  );
}
