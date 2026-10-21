import { Download, RefreshCw } from 'lucide-react';

import { Alert, AlertDescription, AlertTitle, Button, Stack } from '@project/ui';

import type { DesktopUpdaterSnapshot } from '../../../../shared/types/updater-types.js';
import { SettingsSection } from '../../settings/components/settings-layout.js';

export interface UpdaterPanelProps {
  readonly snapshot: DesktopUpdaterSnapshot;
  readonly busy: boolean;
  readonly actionMessage: string | null;
  readonly onCheck: () => void;
  readonly onDownload: () => void;
  readonly onInstall: () => void;
}

function phaseLabel(snapshot: DesktopUpdaterSnapshot): string {
  switch (snapshot.phase) {
    case 'disabled':
      return snapshot.updatesConfigured ? 'Updates unavailable' : 'Updates are not configured';
    case 'idle':
      return 'Up to date';
    case 'checking':
      return 'Checking for updates…';
    case 'available':
      return `Update available (${snapshot.availableVersion})`;
    case 'downloading':
      return 'Downloading update…';
    case 'ready':
      return `Ready to install (${snapshot.availableVersion})`;
    case 'error':
      return 'Update error';
    default:
      return 'Unknown';
  }
}

export function UpdaterPanel({
  snapshot,
  busy,
  actionMessage,
  onCheck,
  onDownload,
  onInstall,
}: UpdaterPanelProps) {
  const showDownload = snapshot.phase === 'available';
  const showInstall = snapshot.phase === 'ready' && snapshot.canInstall;
  const progress =
    snapshot.phase === 'downloading' && snapshot.progress
      ? Math.round(snapshot.progress.percent)
      : null;

  const tone =
    snapshot.phase === 'available' || snapshot.phase === 'ready'
      ? 'brand'
      : snapshot.phase === 'idle'
        ? 'ok'
        : snapshot.phase === 'error'
          ? 'warn'
          : snapshot.phase === 'checking' || snapshot.phase === 'downloading'
            ? 'live'
            : undefined;

  return (
    <SettingsSection
      id="settings-updates"
      icon={Download}
      tone="amber"
      title="Application updates"
      description={`Installed version ${snapshot.currentVersion} · channel ${snapshot.channel}`}
    >
      <div className="cue-settings-row">
        <Stack gap={3}>
          <div className="flex items-center justify-between gap-3">
            <span className="cue-chip" data-tone={tone}>
              <span
                className="cue-dot"
                data-pulse={snapshot.phase === 'checking' || snapshot.phase === 'downloading'}
              />
              {phaseLabel(snapshot)}
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy || snapshot.phase === 'checking' || snapshot.phase === 'downloading'}
              onClick={onCheck}
            >
              <RefreshCw aria-hidden="true" />
              Check for updates
            </Button>
          </div>

          {snapshot.releaseNotes ? (
            <pre className="max-h-32 overflow-auto rounded-xl border border-border bg-foreground/[0.03] p-3 font-mono text-xs whitespace-pre-wrap text-foreground">
              {snapshot.releaseNotes}
            </pre>
          ) : null}

          {progress !== null ? (
            <div className="space-y-1">
              <div className="h-1.5 overflow-hidden rounded-full bg-foreground/10">
                <div
                  className="h-full rounded-full bg-[image:var(--brand-gradient)] transition-[width] duration-300"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <p className="text-xs text-muted-foreground">Download progress: {progress}%</p>
            </div>
          ) : null}

          {snapshot.errorMessage ? (
            <Alert>
              <AlertTitle>Update status</AlertTitle>
              <AlertDescription>{snapshot.errorMessage}</AlertDescription>
            </Alert>
          ) : null}

          {actionMessage ? (
            <p className="text-xs text-muted-foreground" role="status">
              {actionMessage}
            </p>
          ) : null}

          {showDownload || showInstall ? (
            <div className="flex flex-wrap gap-2">
              {showDownload ? (
                <Button type="button" size="sm" disabled={busy} onClick={onDownload}>
                  Download update
                </Button>
              ) : null}
              {showInstall ? (
                <Button type="button" size="sm" disabled={busy} onClick={onInstall}>
                  Restart and install
                </Button>
              ) : null}
            </div>
          ) : null}

          {showInstall ? (
            <p className="text-xs text-muted-foreground">
              Installing restarts the desktop app. Stop listening before you continue so capture
              sessions are not interrupted.
            </p>
          ) : null}

          {!snapshot.updatesConfigured ? (
            <p className="text-[11px] leading-relaxed text-muted-foreground/80">
              Production update delivery stays disabled until a trusted HTTPS feed and signing
              configuration are available.
            </p>
          ) : null}
        </Stack>
      </div>
    </SettingsSection>
  );
}
