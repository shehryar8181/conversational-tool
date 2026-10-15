'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';

import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Stack } from '@project/ui';

import { Banner } from '../../../components/feedback/banner';
import { LoadingState } from '../../../components/feedback/loading-state';
import { PageHeader } from '../../../components/layout/page-header';
import { StatusLabel } from '../../../components/layout/status-label';
import { toUserFacingApiMessage } from '../../../lib/api/api-error';
import { routes } from '../../../lib/routes/routes';
import { accountService } from '../services/account-service';
import type { AccountProfile } from '../types/account';

const portalLinks = [
  {
    href: routes.accountProfile,
    title: 'Account information',
    description: 'Display name and avatar. Email changes require a verified workflow.',
  },
  {
    href: routes.accountSecurity,
    title: 'Security',
    description: 'Change password, manage sessions and devices.',
  },
  {
    href: routes.accountUsage,
    title: 'AI usage & access',
    description: 'Usage totals and entitlement limits. Not a bill.',
  },
  {
    href: routes.accountBilling,
    title: 'Billing',
    description: 'Sandbox Paddle checkout. Not subscription management.',
  },
  {
    href: routes.accountPreferences,
    title: 'Preferences',
    description: 'Personalization and product analytics consent.',
  },
  {
    href: routes.accountProfessionalProfile,
    title: 'Professional profile',
    description: 'Career context used only when personalization is enabled.',
  },
  {
    href: routes.accountPrivacy,
    title: 'Privacy & data',
    description: 'Export your data or delete your account. Distinct from personalization consent.',
  },
  {
    href: routes.sessions,
    title: 'Sessions',
    description: 'Active sign-ins for this account.',
  },
  {
    href: routes.devices,
    title: 'Devices',
    description: 'Registered devices and revocation.',
  },
  {
    href: routes.workspaces,
    title: 'Workspaces',
    description: 'Workspace memberships for this account.',
  },
] as const;

export function AccountOverviewPanel() {
  const [profile, setProfile] = useState<AccountProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      setProfile(await accountService.getProfile(signal));
    } catch (err) {
      if (signal?.aborted || (err instanceof Error && err.name === 'AbortError')) {
        return;
      }
      setError(toUserFacingApiMessage(err));
      setProfile(null);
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

  if (loading) {
    return <LoadingState label="Loading account…" />;
  }

  if (error || !profile) {
    return (
      <Stack gap="md">
        <Banner tone="error">{error ?? 'Unable to load account.'}</Banner>
        <Button type="button" variant="outline" onClick={() => void load()}>
          Retry
        </Button>
      </Stack>
    );
  }

  return (
    <Stack gap="md">
      <PageHeader
        title="Account"
        subtitle="Manage your account information, security, preferences, and AI usage."
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Overview</CardTitle>
          <CardDescription>
            Identity is taken from your signed-in session. Sandbox checkout lives under Billing;
            subscription management is not available yet.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 text-sm sm:grid-cols-2">
          <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
            <strong>{profile.email}</strong>
            <StatusLabel tone={profile.emailVerified ? 'ok' : 'warn'}>
              {profile.emailVerified ? 'Email verified' : 'Email unverified'}
            </StatusLabel>
          </div>
          <p>
            <span className="text-muted-foreground">Display name:</span>{' '}
            {profile.displayName?.trim() || '—'}
          </p>
          <p>
            <span className="text-muted-foreground">Member since:</span>{' '}
            {new Date(profile.createdAt).toLocaleString()}
          </p>
          <p className="font-mono text-xs text-muted-foreground sm:col-span-2">ID {profile.id}</p>
        </CardContent>
      </Card>

      <div className="grid gap-3 md:grid-cols-2">
        {portalLinks.map((link) => (
          <Card key={link.href}>
            <CardHeader>
              <CardTitle className="text-base">
                <Link href={link.href} className="text-foreground no-underline hover:underline">
                  {link.title}
                </Link>
              </CardTitle>
              <CardDescription>{link.description}</CardDescription>
            </CardHeader>
            <CardContent>
              <Button variant="outline" asChild>
                <Link href={link.href}>Open</Link>
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>
    </Stack>
  );
}
