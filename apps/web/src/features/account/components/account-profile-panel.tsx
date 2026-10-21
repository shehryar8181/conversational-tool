'use client';

import { UserRound } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';

import { Button, Card, CardContent, Stack } from '@project/ui';

import { Banner } from '../../../components/feedback/banner';
import { LoadingState } from '../../../components/feedback/loading-state';
import { FormField } from '../../../components/forms/form-field';
import { PageHeader } from '../../../components/layout/page-header';
import { StatusLabel } from '../../../components/layout/status-label';
import { toUserFacingApiMessage } from '../../../lib/api/api-error';
import { routes } from '../../../lib/routes/routes';
import { updateAccountFormSchema } from '../schemas/account-schemas';
import { accountService } from '../services/account-service';
import type { AccountProfile } from '../types/account';

export function AccountProfilePanel() {
  const [profile, setProfile] = useState<AccountProfile | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const data = await accountService.getProfile(signal);
      setProfile(data);
      setDisplayName(data.displayName ?? '');
      setAvatarUrl(data.avatarUrl ?? '');
    } catch (err) {
      if (signal?.aborted || (err instanceof Error && err.name === 'AbortError')) {
        return;
      }
      setError(toUserFacingApiMessage(err));
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSuccess(null);
    setError(null);
    const parsed = updateAccountFormSchema.safeParse({
      displayName,
      avatarUrl,
    });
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
      const updated = await accountService.updateProfile({
        displayName: parsed.data.displayName,
        avatarUrl: parsed.data.avatarUrl === '' ? null : parsed.data.avatarUrl,
      });
      setProfile(updated);
      setDisplayName(updated.displayName ?? '');
      setAvatarUrl(updated.avatarUrl ?? '');
      setSuccess('Profile updated.');
    } catch (err) {
      setError(toUserFacingApiMessage(err));
    } finally {
      setPending(false);
    }
  }

  function onCancel() {
    if (!profile) {
      return;
    }
    setDisplayName(profile.displayName ?? '');
    setAvatarUrl(profile.avatarUrl ?? '');
    setFieldErrors({});
    setSuccess(null);
    setError(null);
  }

  if (loading) {
    return <LoadingState label="Loading account…" />;
  }

  if (!profile && error) {
    return (
      <Stack gap="md">
        <Banner tone="error">{error}</Banner>
        <Button variant="outline" type="button" onClick={() => void load()}>
          Retry
        </Button>
      </Stack>
    );
  }

  if (!profile) {
    return <Banner tone="error">Account profile is unavailable.</Banner>;
  }

  return (
    <Stack gap="md">
      <PageHeader
        icon={UserRound}
        eyebrow="Your account"
        title="Account information"
        subtitle="Manage your profile. Email changes require a separate verified workflow."
      />
      <p className="text-sm">
        <Link href={routes.account} className="underline">
          Back to account
        </Link>
      </p>
      {error ? <Banner tone="error">{error}</Banner> : null}
      {success ? <Banner tone="success">{success}</Banner> : null}
      <Card>
        <CardContent className="pt-6">
          <Stack gap="md">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong>{profile.email}</strong>
              <StatusLabel tone={profile.emailVerified ? 'ok' : 'warn'}>
                {profile.emailVerified ? 'Email verified' : 'Email unverified'}
              </StatusLabel>
            </div>
            <p className="text-sm text-muted-foreground">
              Member since {new Date(profile.createdAt).toLocaleString()}
            </p>
            <form onSubmit={onSubmit} noValidate>
              <Stack gap="md">
                <FormField
                  label="Display name"
                  name="displayName"
                  value={displayName}
                  onChange={(event) => setDisplayName(event.target.value)}
                  error={fieldErrors.displayName}
                  required
                />
                <FormField
                  label="Avatar URL"
                  name="avatarUrl"
                  type="url"
                  value={avatarUrl}
                  onChange={(event) => setAvatarUrl(event.target.value)}
                  error={fieldErrors.avatarUrl}
                  hint="Optional http(s) URL. Leave blank to clear."
                />
                <div className="flex flex-wrap gap-2">
                  <Button type="submit" disabled={pending}>
                    {pending ? 'Saving…' : 'Save changes'}
                  </Button>
                  <Button variant="outline" type="button" onClick={onCancel} disabled={pending}>
                    Cancel
                  </Button>
                </div>
              </Stack>
            </form>
          </Stack>
        </CardContent>
      </Card>
    </Stack>
  );
}
