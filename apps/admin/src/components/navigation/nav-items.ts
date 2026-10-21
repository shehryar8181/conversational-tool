import {
  BarChart3,
  Cpu,
  LayoutDashboard,
  MessageSquareCode,
  MousePointerClick,
  ShieldCheck,
  Users,
  type LucideIcon,
} from 'lucide-react';

import { routes } from '../../lib/routes/routes';

export interface AdminNavItem {
  readonly label: string;
  readonly href: string;
  readonly icon: LucideIcon;
  /** Additional path prefixes that belong to this section (e.g. detail routes). */
  readonly also?: readonly string[];
  readonly exact?: boolean;
}

export interface AdminNavGroup {
  readonly label: string;
  readonly items: readonly AdminNavItem[];
}

export const ADMIN_NAV: readonly AdminNavGroup[] = [
  {
    label: 'Workspace',
    items: [{ label: 'Overview', href: routes.admin, icon: LayoutDashboard, exact: true }],
  },
  {
    label: 'People',
    items: [{ label: 'Users', href: routes.users, icon: Users, also: ['/admin/support'] }],
  },
  {
    label: 'Insights',
    items: [
      { label: 'AI analytics', href: routes.analytics, icon: BarChart3, exact: true },
      { label: 'Product analytics', href: routes.productAnalytics, icon: MousePointerClick },
    ],
  },
  {
    label: 'AI configuration',
    items: [
      { label: 'Prompts', href: routes.prompts, icon: MessageSquareCode },
      { label: 'Models', href: routes.models, icon: Cpu },
    ],
  },
  {
    label: 'Security',
    items: [{ label: 'Audit', href: routes.audit, icon: ShieldCheck }],
  },
];

export function isNavItemActive(item: AdminNavItem, pathname: string | null): boolean {
  if (!pathname) {
    return false;
  }
  if (item.exact) {
    return pathname === item.href;
  }
  return [item.href, ...(item.also ?? [])].some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

const DETAIL_LABELS: readonly { readonly prefix: string; readonly label: string }[] = [
  { prefix: '/admin/support/', label: 'Support diagnostics' },
  { prefix: '/admin/users/', label: 'Account' },
  { prefix: '/admin/prompts/', label: 'Prompt editor' },
];

export function resolveBreadcrumbs(pathname: string | null): {
  readonly section: AdminNavItem | null;
  readonly detail: string | null;
} {
  const section =
    ADMIN_NAV.flatMap((group) => group.items).find((item) => isNavItemActive(item, pathname)) ??
    null;
  const detail = DETAIL_LABELS.find((entry) => pathname?.startsWith(entry.prefix))?.label ?? null;
  return { section, detail };
}

export function initialsFor(name: string | null | undefined, email: string | null | undefined) {
  const source = name?.trim() || email?.split('@')[0] || '?';
  const parts = source.split(/[\s._-]+/).filter(Boolean);
  const letters =
    parts.length >= 2 ? `${parts[0]?.[0] ?? ''}${parts[1]?.[0] ?? ''}` : source.slice(0, 2);
  return letters.toUpperCase();
}
