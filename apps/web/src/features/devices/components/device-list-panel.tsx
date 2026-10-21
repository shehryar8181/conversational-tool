'use client';

import { MonitorSmartphone } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';

import { Button, Card, CardContent, Stack } from '@project/ui';

import { Banner } from '../../../components/feedback/banner';
import { ConfirmDialog } from '../../../components/feedback/confirm-dialog';
import { EmptyState } from '../../../components/feedback/empty-state';
import { LoadingState } from '../../../components/feedback/loading-state';
import { FormField } from '../../../components/forms/form-field';
import { PageHeader } from '../../../components/layout/page-header';
import { StatusLabel } from '../../../components/layout/status-label';
import { toUserFacingApiMessage } from '../../../lib/api/api-error';
import { deviceService } from '../services/device-service';
import type { Device } from '../types/device';

export function DeviceListPanel() {
  const [devices, setDevices] = useState<Device[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [renameDrafts, setRenameDrafts] = useState<Record<string, string>>({});
  const [revokeTarget, setRevokeTarget] = useState<Device | null>(null);

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const list = await deviceService.list(signal);
      setDevices(list);
      setRenameDrafts(Object.fromEntries(list.map((device) => [device.id, device.name])));
    } catch (err) {
      if (signal?.aborted || (err instanceof Error && err.name === 'AbortError')) {
        return;
      }
      setError(toUserFacingApiMessage(err));
      setDevices(null);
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

  async function onRename(device: Device) {
    const name = (renameDrafts[device.id] ?? '').trim();
    if (!name || name === device.name) {
      return;
    }
    setPendingId(device.id);
    setError(null);
    try {
      const updated = await deviceService.rename(device.id, name);
      setDevices((current) =>
        (current ?? []).map((item) => (item.id === updated.id ? updated : item)),
      );
    } catch (err) {
      setError(toUserFacingApiMessage(err));
    } finally {
      setPendingId(null);
    }
  }

  async function onConfirmRevoke() {
    if (!revokeTarget) {
      return;
    }
    setPendingId(revokeTarget.id);
    setError(null);
    try {
      const updated = await deviceService.revoke(revokeTarget.id);
      setDevices((current) =>
        (current ?? []).map((item) => (item.id === updated.id ? updated : item)),
      );
      setRevokeTarget(null);
    } catch (err) {
      setError(toUserFacingApiMessage(err));
    } finally {
      setPendingId(null);
    }
  }

  if (loading) {
    return <LoadingState label="Loading devices…" />;
  }

  return (
    <Stack gap="md">
      <PageHeader
        icon={MonitorSmartphone}
        eyebrow="Connections"
        title="Devices"
        subtitle="Registered installations for your account. Desktop registration arrives with Electron auth."
      />
      {error ? <Banner tone="error">{error}</Banner> : null}
      {!devices || devices.length === 0 ? (
        <EmptyState title="No registered devices">
          Devices appear after a supported desktop client registers an installation. This page does
          not create fake devices.
        </EmptyState>
      ) : (
        <Stack gap="md">
          {devices.map((device) => (
            <Card key={device.id}>
              <CardContent className="pt-6">
                <Stack gap="md">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <strong>{device.name}</strong>
                      <div className="text-sm text-muted-foreground">
                        {device.platform}
                        {device.appVersion ? ` · v${device.appVersion}` : ''}
                      </div>
                    </div>
                    <StatusLabel tone={device.status === 'ACTIVE' ? 'ok' : 'danger'}>
                      {device.status}
                    </StatusLabel>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Created {new Date(device.createdAt).toLocaleString()}
                    {device.lastSeenAt
                      ? ` · Last seen ${new Date(device.lastSeenAt).toLocaleString()}`
                      : ''}
                  </p>
                  {device.status === 'ACTIVE' ? (
                    <>
                      <FormField
                        label="Device name"
                        name={`name-${device.id}`}
                        value={renameDrafts[device.id] ?? ''}
                        onChange={(event) =>
                          setRenameDrafts((current) => ({
                            ...current,
                            [device.id]: event.target.value,
                          }))
                        }
                      />
                      <div className="flex flex-wrap gap-2">
                        <Button
                          variant="outline"
                          type="button"
                          disabled={pendingId === device.id}
                          onClick={() => void onRename(device)}
                        >
                          Save name
                        </Button>
                        <Button
                          variant="destructive"
                          type="button"
                          disabled={pendingId === device.id}
                          onClick={() => setRevokeTarget(device)}
                        >
                          Revoke
                        </Button>
                      </div>
                    </>
                  ) : null}
                </Stack>
              </CardContent>
            </Card>
          ))}
        </Stack>
      )}
      <ConfirmDialog
        open={Boolean(revokeTarget)}
        title="Revoke this device?"
        description="The installation will be marked revoked. This does not automatically end every unbound browser session until desktop session binding exists."
        confirmLabel="Revoke device"
        danger
        pending={pendingId === revokeTarget?.id}
        onCancel={() => setRevokeTarget(null)}
        onConfirm={() => void onConfirmRevoke()}
      />
    </Stack>
  );
}
