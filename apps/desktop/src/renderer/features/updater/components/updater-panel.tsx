import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Stack,
} from '@project/ui';

import type { DesktopUpdaterSnapshot } from '../../../../shared/types/updater-types.js';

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
      return snapshot.updatesConfigured
        ? 'Updates unavailable'
        : 'Updates are not configured';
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

  return (
    <Card className="shadow-none">
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Application updates</CardTitle>
        <CardDescription>
          Installed version {snapshot.currentVersion} · channel {snapshot.channel}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Stack gap={3}>
          <p className="text-sm text-muted-foreground">{phaseLabel(snapshot)}</p>

          {snapshot.releaseNotes ? (
            <pre className="max-h-32 overflow-auto whitespace-pre-wrap rounded-md border border-border bg-muted/30 p-3 text-xs text-foreground">
              {snapshot.releaseNotes}
            </pre>
          ) : null}

          {progress !== null ? (
            <p className="text-xs text-muted-foreground">Download progress: {progress}%</p>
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

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy || snapshot.phase === 'checking' || snapshot.phase === 'downloading'}
              onClick={onCheck}
            >
              Check for updates
            </Button>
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

          {showInstall ? (
            <p className="text-xs text-muted-foreground">
              Installing restarts the desktop app. Stop listening before you continue so capture
              sessions are not interrupted.
            </p>
          ) : null}

          {!snapshot.updatesConfigured ? (
            <p className="text-xs text-muted-foreground">
              Production update delivery stays disabled until a trusted HTTPS feed and signing
              configuration are available.
            </p>
          ) : null}
        </Stack>
      </CardContent>
    </Card>
  );
}
