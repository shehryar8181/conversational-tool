import { Badge, Button } from '@project/ui';

import type { DesktopScreenChangeSnapshot } from '../../../../shared/types/screen-change-types.js';

export interface ScreenChangeControlsProps {
  readonly snapshot: DesktopScreenChangeSnapshot;
  readonly sourceLabel: string | null;
  readonly canStart: boolean;
  readonly disabled?: boolean;
  readonly onStart: () => void;
  readonly onStop: () => void;
}

function statusLabel(snapshot: DesktopScreenChangeSnapshot): string {
  switch (snapshot.phase) {
    case 'starting':
      return 'Starting…';
    case 'monitoring':
      return 'Monitoring';
    case 'change_detected':
      return 'Change detected';
    case 'source_unavailable':
      return 'Source unavailable';
    case 'capture_failed':
      return 'Capture failed';
    case 'stopped':
    default:
      return 'Stopped';
  }
}

function formatDetectedAt(iso: string | undefined): string | null {
  if (!iso) {
    return null;
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return date.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function ScreenChangeControls({
  snapshot,
  sourceLabel,
  canStart,
  disabled = false,
  onStart,
  onStop,
}: ScreenChangeControlsProps) {
  const starting = snapshot.phase === 'starting';
  const active =
    snapshot.monitoring ||
    snapshot.phase === 'monitoring' ||
    snapshot.phase === 'change_detected' ||
    starting;
  const detectedAt = formatDetectedAt(snapshot.lastChange?.detectedAt);

  return (
    <div
      className="flex flex-col gap-1.5 rounded-md border border-border/80 bg-muted/10 px-2 py-2"
      data-testid="screen-change-controls"
      aria-label="Screen change monitoring"
    >
      <div className="flex flex-wrap items-center gap-2">
        {active ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled || starting}
            onClick={() => {
              void onStop();
            }}
            aria-label="Stop screen change monitoring"
            data-testid="screen-change-stop"
          >
            Stop monitoring
          </Button>
        ) : (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled || !canStart}
            onClick={() => {
              void onStart();
            }}
            aria-label="Start screen change monitoring"
            data-testid="screen-change-start"
          >
            Start monitoring
          </Button>
        )}
        <Badge
          variant={snapshot.phase === 'change_detected' ? 'default' : 'secondary'}
          role="status"
          aria-live="polite"
          data-testid="screen-change-status"
        >
          {statusLabel(snapshot)}
        </Badge>
      </div>

      <p className="text-[11px] text-muted-foreground" data-testid="screen-change-help">
        {active
          ? `Sampling ${sourceLabel ?? snapshot.sourceLabel ?? 'the selected source'} for visual changes while monitoring is on.`
          : 'Optionally monitor the selected screen or window for visual changes. Off by default.'}
      </p>

      {snapshot.phase === 'change_detected' && snapshot.lastChange ? (
        <p
          className="text-xs text-foreground"
          role="status"
          aria-live="polite"
          data-testid="screen-change-event"
        >
          Screen changed
          {detectedAt ? ` · ${detectedAt}` : ''}
          {snapshot.lastChange.reason === 'geometry_change' ? ' · Size changed' : ''}
        </p>
      ) : null}

      {snapshot.errorMessage ? (
        <p className="text-xs text-destructive" role="alert" data-testid="screen-change-error">
          {snapshot.errorMessage}
        </p>
      ) : null}
    </div>
  );
}
