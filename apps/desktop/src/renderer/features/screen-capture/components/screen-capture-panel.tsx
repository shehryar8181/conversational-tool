import { AppWindow, Monitor, ScreenShare } from 'lucide-react';

import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@project/ui';

import type { DesktopScreenCaptureSnapshot } from '../../../../shared/types/screen-capture-types.js';
import type { DesktopScreenChangeSnapshot } from '../../../../shared/types/screen-change-types.js';
import type { DesktopScreenVisionSnapshot } from '../../../../shared/types/screen-vision-types.js';

export interface ScreenCapturePanelProps {
  readonly snapshot: DesktopScreenCaptureSnapshot;
  readonly screenChangeSnapshot?: DesktopScreenChangeSnapshot;
  readonly screenVisionSnapshot?: DesktopScreenVisionSnapshot;
  readonly liveEnabled: boolean;
  readonly liveStatusLabel: string;
  readonly showDisclosure?: boolean;
  readonly disabled?: boolean;
  /** Hide the built-in capture button when the host renders its own trigger. */
  readonly showOpenButton?: boolean;
  readonly onToggleLive: () => void;
  readonly onOpenPicker: () => void;
  readonly onCancelPicker: () => void;
  readonly onSelectSource: (sourceId: string) => void;
  readonly onCapture: () => void;
  readonly onAcknowledgeVisionDisclosure?: () => void;
  readonly onCancelVisionDisclosure?: () => void;
  /** @deprecated Kept for host compatibility during transition. */
  readonly screenChangeCanStart?: boolean;
  readonly screenVisionCanUnderstand?: boolean;
  readonly screenVisionCanScreenCode?: boolean;
  readonly screenVisionCanScreenDebug?: boolean;
  readonly screenVisionShowDisclosure?: boolean;
  readonly screenVisionCodingInstruction?: string;
  readonly screenVisionDebuggingInstruction?: string;
  readonly onRecapture?: () => void;
  readonly onClear?: () => void;
  readonly onStartScreenChangeMonitoring?: () => void;
  readonly onStopScreenChangeMonitoring?: () => void;
  readonly onUnderstandScreen?: () => void;
  readonly onScreenCoding?: () => void;
  readonly onScreenDebugging?: () => void;
  readonly onScreenCodingInstructionChange?: (value: string) => void;
  readonly onScreenDebuggingInstructionChange?: (value: string) => void;
}

export function ScreenCapturePanel({
  snapshot,
  screenVisionSnapshot,
  liveEnabled,
  liveStatusLabel,
  showDisclosure = false,
  disabled = false,
  showOpenButton = true,
  onToggleLive,
  onOpenPicker,
  onCancelPicker,
  onSelectSource,
  onCapture,
  onAcknowledgeVisionDisclosure,
  onCancelVisionDisclosure,
}: ScreenCapturePanelProps) {
  const pickerOpen = snapshot.phase === 'listing' || snapshot.phase === 'selecting';
  const capturing = snapshot.phase === 'capturing';
  const screens = snapshot.sources.filter((source) => source.kind === 'screen');
  const windows = snapshot.sources.filter((source) => source.kind === 'window');
  const selected = snapshot.sources.find((source) => source.id === snapshot.selectedSourceId);
  const analyzing =
    screenVisionSnapshot?.phase === 'analyzing' || screenVisionSnapshot?.phase === 'preparing';

  return (
    <section className="flex flex-col gap-2 empty:hidden" aria-label="Screen capture">
      {showOpenButton ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            className="cue-pill-btn"
            disabled={disabled || capturing}
            onClick={() => {
              void onToggleLive();
            }}
            aria-pressed={liveEnabled}
            aria-label={liveEnabled ? 'Turn screen capture off' : 'Turn screen capture on'}
            data-testid="screen-capture-live-toggle"
          >
            <ScreenShare aria-hidden="true" />
            {liveEnabled ? 'Screen ON' : 'Screen OFF'}
          </button>
          <span
            className="cue-chip"
            data-tone={liveEnabled ? 'live' : undefined}
            role="status"
            aria-live="polite"
            data-testid="screen-capture-live-status"
          >
            {liveEnabled ? (
              <>
                {(analyzing || capturing) && <span className="cue-dot" data-pulse="true" />}
                {liveStatusLabel}
              </>
            ) : (
              'Off'
            )}
          </span>
        </div>
      ) : null}

      {snapshot.errorMessage ? (
        <p className="text-sm text-destructive" role="alert" data-testid="screen-capture-error">
          {snapshot.errorMessage}
        </p>
      ) : null}

      {screenVisionSnapshot?.errorMessage ? (
        <p className="text-xs text-destructive" role="alert" data-testid="screen-vision-error">
          {screenVisionSnapshot.errorMessage}
        </p>
      ) : null}

      {liveEnabled && snapshot.capture && snapshot.previewUrl ? (
        <div
          className="cue-surface cue-rise overflow-hidden p-2.5"
          data-testid="screen-capture-preview"
        >
          <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span className="cue-chip" data-tone="brand">
              {snapshot.capture.sourceKind === 'screen' ? 'Screen' : 'Window'}
            </span>
            <span className="truncate" title={snapshot.capture.sourceLabel}>
              {snapshot.capture.sourceLabel}
            </span>
          </div>
          <div className="flex max-h-28 items-center justify-center overflow-hidden rounded-xl bg-black/30 ring-1 ring-white/5">
            <img
              src={snapshot.previewUrl}
              alt={`Captured ${snapshot.capture.sourceKind}: ${snapshot.capture.sourceLabel}`}
              className="max-h-28 max-w-full object-contain"
            />
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">
            Reading your screen automatically. Kept in memory only for this session.
          </p>
        </div>
      ) : null}

      <Dialog
        open={showDisclosure}
        onOpenChange={(open) => {
          if (!open) {
            onCancelVisionDisclosure?.();
          }
        }}
      >
        <DialogContent className="max-w-md" data-testid="screen-vision-disclosure">
          <DialogHeader>
            <DialogTitle>Allow live screen understanding?</DialogTitle>
            <DialogDescription>
              While screen capture is ON, screenshots of the selected screen or window are sent to
              the configured AI provider so ORVAYA can maintain useful context for assistance.
              Screen content may include sensitive information.
            </DialogDescription>
          </DialogHeader>
          <Alert>
            <AlertTitle>Consent required</AlertTitle>
            <AlertDescription>
              Analysis starts only after you agree, and stops when you turn screen capture OFF.
            </AlertDescription>
          </Alert>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onCancelVisionDisclosure?.()}
              data-testid="screen-vision-disclosure-cancel"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => {
                void onAcknowledgeVisionDisclosure?.();
              }}
              data-testid="screen-vision-disclosure-confirm"
            >
              Agree and continue
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={pickerOpen}
        onOpenChange={(open) => {
          if (!open) {
            onCancelPicker();
          }
        }}
      >
        <DialogContent className="max-h-[85vh] max-w-lg overflow-hidden sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Choose what to read</DialogTitle>
            <DialogDescription>
              Select a screen or application window. ORVAYA will capture and update screen context
              automatically while capture stays ON.
            </DialogDescription>
          </DialogHeader>

          {snapshot.phase === 'listing' ? (
            <p
              className="text-sm text-muted-foreground"
              role="status"
              data-testid="screen-capture-listing"
            >
              Looking for screens and windows…
            </p>
          ) : (
            <div
              className="max-h-72 space-y-4 overflow-auto pr-1"
              data-testid="screen-capture-sources"
            >
              {snapshot.errorMessage ? (
                <p
                  className="text-sm text-destructive"
                  role="alert"
                  data-testid="screen-capture-picker-error"
                >
                  {snapshot.errorMessage}
                </p>
              ) : null}
              {screens.length > 0 ? (
                <SourceGroup
                  title="Screens"
                  sources={screens}
                  selectedSourceId={snapshot.selectedSourceId}
                  onSelect={onSelectSource}
                />
              ) : null}
              {windows.length > 0 ? (
                <SourceGroup
                  title="Windows"
                  sources={windows}
                  selectedSourceId={snapshot.selectedSourceId}
                  onSelect={onSelectSource}
                />
              ) : null}
              {screens.length === 0 && windows.length === 0 && !snapshot.errorMessage ? (
                <p className="text-sm text-muted-foreground" role="status">
                  No capture sources are available.
                </p>
              ) : null}
            </div>
          )}

          <DialogFooter className="gap-2 sm:gap-2">
            <Button type="button" variant="outline" onClick={onCancelPicker}>
              Cancel
            </Button>
            {snapshot.phase === 'selecting' && snapshot.sources.length === 0 ? (
              <Button
                type="button"
                variant="secondary"
                disabled={capturing}
                onClick={() => {
                  void onOpenPicker();
                }}
                data-testid="screen-capture-retry"
              >
                Retry
              </Button>
            ) : null}
            <Button
              type="button"
              disabled={!selected || capturing || snapshot.phase === 'listing'}
              onClick={() => {
                void onCapture();
              }}
              aria-label={
                selected
                  ? `Start reading ${selected.kind === 'screen' ? 'screen' : 'window'} ${selected.label}`
                  : 'Start reading selected source'
              }
              data-testid="screen-capture-confirm"
            >
              Start reading
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

function SourceGroup({
  title,
  sources,
  selectedSourceId,
  onSelect,
}: {
  readonly title: string;
  readonly sources: DesktopScreenCaptureSnapshot['sources'];
  readonly selectedSourceId: string | null;
  readonly onSelect: (sourceId: string) => void;
}) {
  return (
    <div>
      <p className="mb-2 text-xs font-medium text-muted-foreground">{title}</p>
      <ul className="grid grid-cols-2 gap-2" role="listbox" aria-label={title}>
        {sources.map((source) => {
          const selected = source.id === selectedSourceId;
          return (
            <li key={source.id}>
              <button
                type="button"
                role="option"
                aria-selected={selected}
                className={
                  selected
                    ? 'flex w-full flex-col gap-1.5 rounded-xl border border-primary/70 bg-primary/10 p-2 text-left shadow-[0_0_0_3px_color-mix(in_oklab,var(--primary)_18%,transparent)] transition'
                    : 'flex w-full flex-col gap-1.5 rounded-xl border border-border bg-foreground/[0.03] p-2 text-left transition hover:border-primary/40 hover:bg-primary/5'
                }
                onClick={() => {
                  onSelect(source.id);
                }}
              >
                <div className="flex aspect-video items-center justify-center overflow-hidden rounded-lg bg-black/25">
                  {source.thumbnailDataUrl ? (
                    <img
                      src={source.thumbnailDataUrl}
                      alt=""
                      className="h-full w-full object-contain"
                    />
                  ) : source.kind === 'screen' ? (
                    <Monitor className="size-6 text-muted-foreground" aria-hidden="true" />
                  ) : (
                    <AppWindow className="size-6 text-muted-foreground" aria-hidden="true" />
                  )}
                </div>
                <span className="truncate text-xs font-medium text-foreground">{source.label}</span>
                <span className="text-[10px] text-muted-foreground">
                  {source.kind === 'screen' ? 'Screen' : 'Window'}
                  {selected ? ' · Selected' : ''}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
