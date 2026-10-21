import {
  Building2,
  CreditCard,
  Gauge,
  History,
  LayoutDashboard,
  Lock,
  MonitorSmartphone,
  ShieldCheck,
  SlidersHorizontal,
  UserRound,
  type LucideIcon,
} from 'lucide-react';

import { routes } from '../../lib/routes/routes';

export interface AppNavItem {
  readonly href: string;
  readonly label: string;
  readonly icon: LucideIcon;
  /** Extra routes that should highlight this item. */
  readonly matches?: readonly string[];
}

export interface AppNavGroup {
  readonly label: string;
  readonly items: readonly AppNavItem[];
}

/*
 * Labels are matched by e2e tests via substring role-name lookups inside the
 * "Application" navigation, so no other label may contain "Account".
 */
export const APP_NAV: readonly AppNavGroup[] = [
  {
    label: 'Overview',
    items: [{ href: routes.app, label: 'Dashboard', icon: LayoutDashboard }],
  },
  {
    label: 'Your account',
    items: [
      {
        href: routes.account,
        label: 'Account',
        icon: UserRound,
        matches: [routes.accountProfile, routes.accountProfessionalProfile],
      },
      { href: routes.accountSecurity, label: 'Security', icon: ShieldCheck },
      { href: routes.accountPreferences, label: 'Preferences', icon: SlidersHorizontal },
      { href: routes.accountPrivacy, label: 'Privacy & data', icon: Lock },
    ],
  },
  {
    label: 'Plan',
    items: [
      { href: routes.accountUsage, label: 'Usage', icon: Gauge },
      { href: routes.accountBilling, label: 'Billing', icon: CreditCard },
    ],
  },
  {
    label: 'Connections',
    items: [
      { href: routes.workspaces, label: 'Workspaces', icon: Building2 },
      { href: routes.devices, label: 'Devices', icon: MonitorSmartphone },
      { href: routes.sessions, label: 'Sessions', icon: History },
    ],
  },
];

export function isNavItemActive(item: AppNavItem, pathname: string | null): boolean {
  if (!pathname) {
    return false;
  }
  const path = pathname.replace(/\/+$/, '') || '/';
  return path === item.href || (item.matches?.includes(path) ?? false);
}

export function findActiveNavItem(pathname: string | null): AppNavItem | undefined {
  for (const group of APP_NAV) {
    const match = group.items.find((item) => isNavItemActive(item, pathname));
    if (match) {
      return match;
    }
  }
  return undefined;
}

export function initialsFor(name?: string | null, email?: string | null): string {
  const source = name?.trim() || email?.split('@')[0] || '';
  const parts = source.split(/[\s._-]+/).filter(Boolean);
  const letters =
    parts.length > 1 ? `${parts[0]?.[0] ?? ''}${parts[1]?.[0] ?? ''}` : source.slice(0, 2);
  return letters.toUpperCase() || 'C';
}
