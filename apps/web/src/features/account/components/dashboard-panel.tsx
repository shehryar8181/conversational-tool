'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Building2,
  Check,
  Gauge,
  History,
  MailCheck,
  MonitorSmartphone,
  ShieldCheck,
  SlidersHorizontal,
  UserRound,
  type LucideIcon,
} from 'lucide-react';

import { Button, Stack } from '@project/ui';

import { Banner } from '../../../components/feedback/banner';
import { LoadingState } from '../../../components/feedback/loading-state';
import { StatusLabel } from '../../../components/layout/status-label';
import { initialsFor } from '../../../components/navigation/app-nav-items';
import { toUserFacingApiMessage } from '../../../lib/api/api-error';
import { routes } from '../../../lib/routes/routes';
import { deviceService } from '../../devices/services/device-service';
import { sessionService } from '../../sessions/services/session-service';
import { workspaceService } from '../../workspaces/services/workspace-service';
import { accountService } from '../services/account-service';
import type { AccountProfile } from '../types/account';

const QUICK_LINKS: readonly {
  href: string;
  title: string;
  description: string;
  icon: LucideIcon;
}[] = [
  {
    href: routes.account,
    title: 'Account',
    description: 'Identity, profile, and portal sections.',
    icon: UserRound,
  },
  {
    href: routes.accountSecurity,
    title: 'Security',
    description: 'Password and sign-in controls.',
    icon: ShieldCheck,
  },
  {
    href: routes.accountUsage,
    title: 'Usage',
    description: 'AI usage totals and entitlement limits.',
    icon: Gauge,
  },
  {
    href: routes.accountPreferences,
    title: 'Preferences',
    description: 'Personalization and analytics consent.',
    icon: SlidersHorizontal,
  },
  {
    href: routes.workspaces,
    title: 'Workspaces',
    description: 'Memberships for this account.',
    icon: Building2,
  },
  {
    href: routes.devices,
    title: 'Devices',
    description: 'Registered desktop installations.',
    icon: MonitorSmartphone,
  },
  {
    href: routes.sessions,
    title: 'Sessions',
    description: 'Active sign-ins you can revoke.',
    icon: History,
  },
];

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) {
    return 'Good morning';
  }
  if (hour < 18) {
    return 'Good afternoon';
  }
  return 'Good evening';
}

export function DashboardPanel() {
  const [profile, setProfile] = useState<AccountProfile | null>(null);
  const [workspaceName, setWorkspaceName] = useState<string | null>(null);
  const [deviceCount, setDeviceCount] = useState<number | null>(null);
  const [sessionCount, setSessionCount] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError(null);
      try {
        // Profile + summary lists are independent — fetch concurrently (M53).
        const [account, workspaces, devices, sessions] = await Promise.all([
          accountService.getProfile(controller.signal),
          workspaceService.listMemberships(controller.signal).catch(() => null),
          deviceService.list(controller.signal).catch(() => null),
          sessionService.list(controller.signal).catch(() => null),
        ]);
        setProfile(account);
        const personal = workspaces?.find((item) => item.type === 'PERSONAL');
        setWorkspaceName(personal?.name ?? workspaces?.[0]?.name ?? null);
        setDeviceCount(devices ? devices.filter((item) => item.status === 'ACTIVE').length : null);
        setSessionCount(sessions ? sessions.length : null);
      } catch (err) {
        if (controller.signal.aborted || (err instanceof Error && err.name === 'AbortError')) {
          return;
        }
        setError(toUserFacingApiMessage(err));
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }
    void load();
    return () => controller.abort();
  }, []);

  if (loading) {
    return <LoadingState label="Loading dashboard…" />;
  }

  if (error || !profile) {
    return <Banner tone="error">{error ?? 'Unable to load dashboard.'}</Banner>;
  }

  const firstName = profile.displayName?.trim().split(/\s+/)[0];
  const setupSteps = [
    {
      title: 'Verify your email',
      body: 'Confirms the address used for sign-in and recovery.',
      done: profile.emailVerified,
      href: routes.verifyEmail,
    },
    {
      title: 'Sign in on the desktop app',
      body: 'Live assistance runs in the desktop app; it appears under Devices once registered.',
      done: (deviceCount ?? 0) > 0,
      href: routes.devices,
    },
    {
      title: 'Review your preferences',
      body: 'Personalization and analytics stay off until you turn them on.',
      done: false,
      href: routes.accountPreferences,
    },
  ];
  const completed = setupSteps.filter((step) => step.done).length;

  return (
    <Stack gap="lg">
      <section className="cue-surface app-hero cue-rise">
        <div className="relative z-10 flex flex-wrap items-center gap-5">
          <span className="cue-avatar" data-size="lg" aria-hidden="true">
            <span>{initialsFor(profile.displayName, profile.email)}</span>
          </span>
          <div className="min-w-0 flex-1">
            <p className="cue-eyebrow">Dashboard</p>
            <h1 className="mt-1 text-[1.9rem] leading-tight font-semibold tracking-[-0.035em] text-foreground">
              {greeting()}
              {firstName ? `, ${firstName}` : ''}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <span className="truncate">{profile.email}</span>
              <StatusLabel tone={profile.emailVerified ? 'ok' : 'warn'}>
                {profile.emailVerified ? 'Verified' : 'Unverified'}
              </StatusLabel>
            </div>
          </div>
          <Button variant="outline" asChild>
            <Link href={routes.accountProfile}>Edit profile</Link>
          </Button>
        </div>
      </section>

      <dl className="cue-stagger m-0 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="cue-stat" data-tone="brand">
          <dt>
            <Building2 aria-hidden="true" />
            Personal workspace
          </dt>
          <dd className="text-lg">{workspaceName ?? 'Unavailable'}</dd>
        </div>
        <div className="cue-stat" data-tone="info">
          <dt>
            <MonitorSmartphone aria-hidden="true" />
            Active devices
          </dt>
          <dd>{deviceCount === null ? 'Unavailable' : deviceCount}</dd>
        </div>
        <div className="cue-stat" data-tone="ok">
          <dt>
            <History aria-hidden="true" />
            Sessions
          </dt>
          <dd>{sessionCount === null ? 'Unavailable' : sessionCount}</dd>
        </div>
        <div className="cue-stat" data-tone={profile.emailVerified ? 'ok' : 'warn'}>
          <dt>
            <MailCheck aria-hidden="true" />
            Email status
          </dt>
          <dd className="text-lg">{profile.emailVerified ? 'Verified' : 'Needs verification'}</dd>
        </div>
      </dl>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
        <section className="cue-surface cue-rise p-5 md:p-6" aria-labelledby="setup-title">
          <div className="flex items-center justify-between gap-3">
            <h2 id="setup-title" className="text-base font-semibold">
              Get set up
            </h2>
            <span className="cue-chip" data-tone={completed === setupSteps.length ? 'ok' : 'brand'}>
              {completed}/{setupSteps.length} done
            </span>
          </div>
          <div
            className="mt-4 h-1.5 overflow-hidden rounded-full bg-[color-mix(in_oklab,var(--foreground)_8%,transparent)]"
            aria-hidden="true"
          >
            <div
              className="h-full rounded-full bg-[image:var(--brand-gradient)] transition-[width] duration-700"
              style={{ width: `${Math.max(6, (completed / setupSteps.length) * 100)}%` }}
            />
          </div>
          <ol className="mt-5 grid list-none gap-1 p-0">
            {setupSteps.map((step) => (
              <li key={step.title}>
                <Link
                  href={step.href}
                  className="flex gap-3 rounded-xl p-2.5 text-inherit no-underline transition-colors hover:bg-[color-mix(in_oklab,var(--primary)_6%,transparent)] hover:no-underline"
                >
                  <span
                    className={
                      step.done
                        ? 'grid size-6 shrink-0 place-items-center rounded-full bg-[var(--success)] text-[var(--success-foreground)]'
                        : 'grid size-6 shrink-0 place-items-center rounded-full border border-dashed border-[color-mix(in_oklab,var(--foreground)_25%,transparent)]'
                    }
                    aria-hidden="true"
                  >
                    {step.done ? <Check className="size-3.5" /> : null}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-foreground">
                      {step.title}
                      {step.done ? <span className="sr-only"> (done)</span> : null}
                    </span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                      {step.body}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="shortcuts-title">
          <h2 id="shortcuts-title" className="sr-only">
            Shortcuts
          </h2>
          <ul className="cue-stagger m-0 grid list-none gap-3 p-0 sm:grid-cols-2">
            {QUICK_LINKS.map(({ href, title, description, icon: Icon }) => (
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
        </section>
      </div>
    </Stack>
  );
}
