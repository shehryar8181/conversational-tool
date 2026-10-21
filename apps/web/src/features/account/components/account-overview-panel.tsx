'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Briefcase,
  Building2,
  CreditCard,
  Gauge,
  History,
  IdCard,
  Lock,
  MonitorSmartphone,
  ShieldCheck,
  SlidersHorizontal,
  UserRound,
  type LucideIcon,
} from 'lucide-react';

import { Button, Stack } from '@project/ui';

import { Banner } from '../../../components/feedback/banner';
import { LoadingState } from '../../../components/feedback/loading-state';
import { PageHeader } from '../../../components/layout/page-header';
import { StatusLabel } from '../../../components/layout/status-label';
import { initialsFor } from '../../../components/navigation/app-nav-items';
import { toUserFacingApiMessage } from '../../../lib/api/api-error';
import { routes } from '../../../lib/routes/routes';
import { accountService } from '../services/account-service';
import type { AccountProfile } from '../types/account';

/*
 * Tile titles are plain text, not headings: e2e tests look up the page's
 * "Account" heading by substring, which "Account information" would also match.
 */
const portalLinks: readonly {
  href: string;
  title: string;
  description: string;
  icon: LucideIcon;
}[] = [
  {
    href: routes.accountProfile,
    title: 'Account information',
    description: 'Display name and avatar. Email changes require a verified workflow.',
    icon: IdCard,
  },
  {
    href: routes.accountSecurity,
    title: 'Security',
    description: 'Change password, manage sessions and devices.',
    icon: ShieldCheck,
  },
  {
    href: routes.accountUsage,
    title: 'AI usage & access',
    description: 'Usage totals and entitlement limits. Not a bill.',
    icon: Gauge,
  },
  {
    href: routes.accountBilling,
    title: 'Billing',
    description: 'Sandbox Paddle checkout. Not subscription management.',
    icon: CreditCard,
  },
  {
    href: routes.accountPreferences,
    title: 'Preferences',
    description: 'Personalization and product analytics consent.',
    icon: SlidersHorizontal,
  },
  {
    href: routes.accountProfessionalProfile,
    title: 'Professional profile',
    description: 'Career context used only when personalization is enabled.',
    icon: Briefcase,
  },
  {
    href: routes.accountPrivacy,
    title: 'Privacy & data',
    description: 'Export your data or delete your account. Distinct from personalization consent.',
    icon: Lock,
  },
  {
    href: routes.sessions,
    title: 'Sessions',
    description: 'Active sign-ins for this account.',
    icon: History,
  },
  {
    href: routes.devices,
    title: 'Devices',
    description: 'Registered devices and revocation.',
    icon: MonitorSmartphone,
  },
  {
    href: routes.workspaces,
    title: 'Workspaces',
    description: 'Workspace memberships for this account.',
    icon: Building2,
  },
];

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
    <Stack gap="lg">
      <PageHeader
        icon={UserRound}
        eyebrow="Your account"
        title="Account"
        subtitle="Manage your account information, security, preferences, and AI usage."
      />

      <section className="cue-surface app-hero cue-rise" aria-label="Overview">
        <div className="relative z-10 flex flex-wrap items-start gap-5">
          <span className="cue-avatar" data-size="lg" aria-hidden="true">
            <span>{initialsFor(profile.displayName, profile.email)}</span>
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <strong className="truncate text-lg font-semibold tracking-[-0.02em]">
                {profile.email}
              </strong>
              <StatusLabel tone={profile.emailVerified ? 'ok' : 'warn'}>
                {profile.emailVerified ? 'Email verified' : 'Email unverified'}
              </StatusLabel>
            </div>
            <dl className="mt-4 grid gap-x-8 gap-y-3 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-xs text-muted-foreground">Display name</dt>
                <dd className="mt-0.5 font-medium">{profile.displayName?.trim() || '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Member since</dt>
                <dd className="mt-0.5 font-medium">
                  {new Date(profile.createdAt).toLocaleDateString(undefined, {
                    year: 'numeric',
                    month: 'short',
                    day: 'numeric',
                  })}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs text-muted-foreground">Account ID</dt>
                <dd className="mt-0.5 truncate font-mono text-xs">{profile.id}</dd>
              </div>
            </dl>
            <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
              Identity is taken from your signed-in session. Sandbox checkout lives under Billing;
              subscription management is not available yet.
            </p>
          </div>
        </div>
      </section>

      <ul className="cue-stagger m-0 grid list-none gap-3 p-0 sm:grid-cols-2 xl:grid-cols-3">
        {portalLinks.map(({ href, title, description, icon: Icon }) => (
          <li key={href}>
            <Link href={href} className="cue-surface cue-tile-link h-full">
              <span className="flex items-start justify-between">
                <span className="cue-icon-tile" data-size="sm" aria-hidden="true">
                  <Icon />
                </span>
                <ArrowUpRight className="cue-tile-link__arrow size-4" aria-hidden="true" />
              </span>
              <span>
                <span className="block text-sm font-semibold text-foreground">{title}</span>
                <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                  {description}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Stack>
  );
}
