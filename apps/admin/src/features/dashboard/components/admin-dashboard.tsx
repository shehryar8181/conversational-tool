'use client';

import Link from 'next/link';
import {
  ArrowUpRight,
  BadgeCheck,
  BarChart3,
  Cpu,
  KeyRound,
  LayoutGrid,
  Lock,
  MessageSquareCode,
  MousePointerClick,
  ShieldCheck,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { useMemo } from 'react';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@project/ui';

import { routes } from '../../../lib/routes/routes';
import { useAdminMe } from '../../administration/state/admin-me-context';

interface ModuleTile {
  readonly title: string;
  readonly ariaLabel: string;
  readonly description: string;
  readonly href: string;
  readonly icon: LucideIcon;
  readonly permission: string;
}

const MODULES: readonly ModuleTile[] = [
  {
    title: 'Users',
    ariaLabel: 'Open the account directory',
    description: 'Search accounts, review sessions and run support diagnostics.',
    href: routes.users,
    icon: Users,
    permission: 'users:read',
  },
  {
    title: 'AI analytics',
    ariaLabel: 'Open AI usage analytics',
    description: 'Provider attempts, outcomes, tokens and latency over time.',
    href: routes.analytics,
    icon: BarChart3,
    permission: 'analytics:read',
  },
  {
    title: 'Product analytics',
    ariaLabel: 'Open product adoption analytics',
    description: 'Consented, first-party adoption metrics without identifiers.',
    href: routes.productAnalytics,
    icon: MousePointerClick,
    permission: 'analytics:read',
  },
  {
    title: 'Prompts',
    ariaLabel: 'Open the prompt catalog',
    description: 'Versioned system instructions with publish history.',
    href: routes.prompts,
    icon: MessageSquareCode,
    permission: 'prompts:read',
  },
  {
    title: 'Models',
    ariaLabel: 'Open model routing',
    description: 'Approved model catalog and per-feature routing overrides.',
    href: routes.models,
    icon: Cpu,
    permission: 'models:read',
  },
  {
    title: 'Audit',
    ariaLabel: 'Open the audit trail',
    description: 'Append-only record of administrative and security events.',
    href: routes.audit,
    icon: ShieldCheck,
    permission: 'audit:read',
  },
];

function greeting(date = new Date()): string {
  const hour = date.getHours();
  if (hour < 12) {
    return 'Good morning';
  }
  if (hour < 18) {
    return 'Good afternoon';
  }
  return 'Good evening';
}

function formatRole(role: string): string {
  return role
    .toLowerCase()
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

/**
 * Overview uses AdminMe already loaded by ProtectedAdminShell (M53: no duplicate fetch).
 */
export function AdminDashboard() {
  const data = useAdminMe();
  const permissions = data.admin.permissions;
  const firstName = data.user.displayName?.trim().split(/\s+/)[0] || data.user.email.split('@')[0];

  const grouped = useMemo(() => {
    const groups = new Map<string, string[]>();
    for (const permission of permissions) {
      const [resource = permission, action = ''] = permission.split(':');
      groups.set(resource, [...(groups.get(resource) ?? []), action]);
    }
    return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [permissions]);

  const accessibleModules = MODULES.filter((module) => permissions.includes(module.permission));

  return (
    <div className="flex flex-col gap-6">
      <section className="cue-surface cue-rise relative overflow-hidden p-6 sm:p-8">
        <div
          className="pointer-events-none absolute -top-24 -right-16 size-72 rounded-full bg-[radial-gradient(closest-side,color-mix(in_oklab,var(--brand-2)_45%,transparent),transparent)] blur-2xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-28 right-40 size-64 rounded-full bg-[radial-gradient(closest-side,color-mix(in_oklab,var(--brand-3)_35%,transparent),transparent)] blur-2xl"
          aria-hidden="true"
        />
        <div className="relative flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-2xl">
            <p className="cue-eyebrow">Administration overview</p>
            <h1 className="mt-2 text-3xl leading-tight font-semibold tracking-[-0.04em] text-foreground sm:text-[2.5rem]">
              {greeting()}, <span className="cue-gradient-text">{firstName}</span>
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
              Verified administrative identity for this session. Everything you can reach below is
              resolved server-side from your role — client state can never elevate it.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="cue-chip" data-tone="brand">
              <KeyRound className="size-3" aria-hidden="true" />
              {formatRole(data.admin.role)}
            </span>
            <span className="cue-chip" data-tone="ok">
              <span className="cue-dot" data-pulse="true" />
              {data.admin.status}
            </span>
          </div>
        </div>
      </section>

      <dl className="cue-stagger grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="admin-stat" data-tone="brand">
          <dt>Role</dt>
          <dd className="text-xl">{formatRole(data.admin.role)}</dd>
        </div>
        <div className="admin-stat" data-tone="ok">
          <dt>Access status</dt>
          <dd className="text-xl">{data.admin.status}</dd>
        </div>
        <div className="admin-stat" data-tone="info">
          <dt>Permissions granted</dt>
          <dd>{permissions.length}</dd>
        </div>
        <div className="admin-stat" data-tone="warn">
          <dt>Modules available</dt>
          <dd>
            {accessibleModules.length}
            <span className="ml-1 text-base font-medium text-muted-foreground">
              / {MODULES.length}
            </span>
          </dd>
        </div>
      </dl>

      <section aria-labelledby="modules-heading" className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <LayoutGrid className="size-4 text-muted-foreground" aria-hidden="true" />
          <h2 id="modules-heading" className="text-[15px] font-semibold text-foreground">
            Modules
          </h2>
        </div>
        <ul className="cue-stagger m-0 grid list-none gap-3 p-0 sm:grid-cols-2 xl:grid-cols-3">
          {MODULES.map((module) => {
            const allowed = permissions.includes(module.permission);
            const Icon = module.icon;
            return (
              <li key={module.href}>
                <Link
                  href={module.href}
                  aria-label={module.ariaLabel}
                  className="cue-surface admin-tile-link h-full"
                  data-allowed={allowed}
                >
                  <div className="flex items-start justify-between">
                    <span className="page-header__icon size-10" aria-hidden="true">
                      <Icon className="size-[18px]" />
                    </span>
                    <ArrowUpRight
                      className="admin-tile-link__arrow size-4 text-muted-foreground"
                      aria-hidden="true"
                    />
                  </div>
                  <div>
                    <p className="font-semibold tracking-[-0.01em] text-foreground">
                      {module.title}
                    </p>
                    <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
                      {module.description}
                    </p>
                  </div>
                  <div className="mt-auto flex items-center gap-2">
                    {allowed ? (
                      <span className="cue-chip" data-tone="ok">
                        <BadgeCheck className="size-3" aria-hidden="true" />
                        Access granted
                      </span>
                    ) : (
                      <span className="cue-chip">
                        <Lock className="size-3" aria-hidden="true" />
                        Requires {module.permission}
                      </span>
                    )}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <Card aria-labelledby="identity-heading" className="cue-rise">
          <CardHeader>
            <CardTitle id="identity-heading">Identity</CardTitle>
            <CardDescription>The administrator bound to this session.</CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="divide-y divide-[var(--surface-border)] text-sm">
              {[
                ['Display name', data.user.displayName || '—'],
                ['Email', data.user.email],
                ['Role', data.admin.role],
                ['Status', data.admin.status],
              ].map(([label, value]) => (
                <div key={label} className="flex items-center justify-between gap-4 py-2.5">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="truncate text-right font-medium text-foreground">{value}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>

        <Card aria-labelledby="permissions-heading" className="cue-rise">
          <CardHeader>
            <CardTitle id="permissions-heading">Permissions</CardTitle>
            <CardDescription>
              Resolved server-side from the administrative role. Client state cannot elevate these
              values.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="m-0 grid list-none gap-2 p-0 sm:grid-cols-2">
              {grouped.map(([resource, actions]) => (
                <li
                  key={resource}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[var(--surface-border)] bg-[color-mix(in_oklab,var(--foreground)_3%,transparent)] px-3 py-2"
                >
                  <span className="font-mono text-xs text-foreground">{resource}</span>
                  <span className="flex flex-wrap justify-end gap-1">
                    {actions.map((action) => (
                      <span
                        key={action}
                        className="rounded-full bg-[color-mix(in_oklab,var(--primary)_13%,transparent)] px-2 py-0.5 font-mono text-[10.5px] text-[var(--accent-foreground)]"
                      >
                        {action || 'all'}
                      </span>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
