'use client';

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Stack,
  StatusLabel,
} from '@project/ui';

import { useAdminMe } from '../../administration/state/admin-me-context';

/**
 * Overview uses AdminMe already loaded by ProtectedAdminShell (M53: no duplicate fetch).
 */
export function AdminDashboard() {
  const data = useAdminMe();

  return (
    <Stack gap="md">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Administration overview</h1>
        <p className="text-sm text-muted-foreground">
          Verified administrative identity for this session. Operational modules will appear in
          later milestones.
        </p>
      </header>

      <Card aria-labelledby="identity-heading">
        <CardHeader>
          <CardTitle id="identity-heading">Identity</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-3 sm:grid-cols-[minmax(8rem,auto)_1fr]">
            <dt className="text-sm font-medium text-muted-foreground">Display name</dt>
            <dd>{data.user.displayName || '—'}</dd>
            <dt className="text-sm font-medium text-muted-foreground">Email</dt>
            <dd>{data.user.email}</dd>
            <dt className="text-sm font-medium text-muted-foreground">Role</dt>
            <dd>
              <StatusLabel tone="success" label={data.admin.role} />
            </dd>
            <dt className="text-sm font-medium text-muted-foreground">Status</dt>
            <dd>
              <StatusLabel tone="success" label={data.admin.status} />
            </dd>
          </dl>
        </CardContent>
      </Card>

      <Card aria-labelledby="permissions-heading">
        <CardHeader>
          <CardTitle id="permissions-heading">Permissions</CardTitle>
          <CardDescription>
            Resolved server-side from the administrative role. Client state cannot elevate these
            values.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="flex flex-col gap-2 text-sm">
            {data.admin.permissions.map((permission) => (
              <li
                key={permission}
                className="rounded-md border border-border bg-muted/40 px-3 py-2 font-mono text-xs"
              >
                {permission}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </Stack>
  );
}
