import { Eye, EyeOff } from 'lucide-react';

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
      className="cue-surface flex flex-col gap-1.5 rounded-2xl px-2.5 py-2"
      data-testid="screen-change-controls"
      aria-label="Screen change monitoring"
    >
      <div className="flex flex-wrap items-center gap-1.5">
        {active ? (
          <button
            type="button"
            className="cue-pill-btn"
            disabled={disabled || starting}
            onClick={() => {
              void onStop();
            }}
            aria-label="Stop screen change monitoring"
            data-testid="screen-change-stop"
          >
            <EyeOff aria-hidden="true" />
            Stop monitoring
          </button>
        ) : (
          <button
            type="button"
            className="cue-pill-btn"
            disabled={disabled || !canStart}
            onClick={() => {
              void onStart();
            }}
            aria-label="Start screen change monitoring"
            data-testid="screen-change-start"
          >
            <Eye aria-hidden="true" />
            Start monitoring
          </button>
        )}
        <span
          className="cue-chip"
          data-tone={snapshot.phase === 'change_detected' ? 'brand' : active ? 'live' : undefined}
          role="status"
          aria-live="polite"
          data-testid="screen-change-status"
        >
          <span className="cue-dot" data-pulse={active} />
          {statusLabel(snapshot)}
        </span>
      </div>

      <p
        className="text-[11px] leading-snug text-muted-foreground"
        data-testid="screen-change-help"
      >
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
