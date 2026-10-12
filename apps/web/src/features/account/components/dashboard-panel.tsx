'use client';

import { useEffect, useState } from 'react';

import { Button, Card, CardContent, Stack } from '@project/ui';

import { Banner } from '../../../components/feedback/banner';
import { LoadingState } from '../../../components/feedback/loading-state';
import { PageHeader } from '../../../components/layout/page-header';
import { StatusLabel } from '../../../components/layout/status-label';
import { toUserFacingApiMessage } from '../../../lib/api/api-error';
import { routes } from '../../../lib/routes/routes';
import { deviceService } from '../../devices/services/device-service';
import { sessionService } from '../../sessions/services/session-service';
import { workspaceService } from '../../workspaces/services/workspace-service';
import { accountService } from '../services/account-service';
import type { AccountProfile } from '../types/account';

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

  return (
    <Stack gap="md">
      <PageHeader
        title={`Welcome${profile.displayName ? `, ${profile.displayName}` : ''}`}
        subtitle="Your customer account portal is connected to the live backend."
      />
      <Card>
        <CardContent className="pt-6">
          <Stack gap="md">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong>{profile.email}</strong>
              <StatusLabel tone={profile.emailVerified ? 'ok' : 'warn'}>
                {profile.emailVerified ? 'Verified' : 'Unverified'}
              </StatusLabel>
            </div>
            <p className="text-sm text-muted-foreground">
              Personal workspace: {workspaceName ?? 'Unavailable'}
            </p>
            <p className="text-sm text-muted-foreground">
              Active devices: {deviceCount === null ? 'Unavailable' : deviceCount}
              {' · '}
              Sessions: {sessionCount === null ? 'Unavailable' : sessionCount}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" asChild>
                <a href={routes.account}>Account</a>
              </Button>
              <Button variant="outline" asChild>
                <a href={routes.accountSecurity}>Security</a>
              </Button>
              <Button variant="outline" asChild>
                <a href={routes.accountUsage}>Usage</a>
              </Button>
              <Button variant="outline" asChild>
                <a href={routes.accountPreferences}>Preferences</a>
              </Button>
              <Button variant="outline" asChild>
                <a href={routes.workspaces}>Workspaces</a>
              </Button>
              <Button variant="outline" asChild>
                <a href={routes.devices}>Devices</a>
              </Button>
              <Button variant="outline" asChild>
                <a href={routes.sessions}>Sessions</a>
              </Button>
            </div>
          </Stack>
        </CardContent>
      </Card>
    </Stack>
  );
}
