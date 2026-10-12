import { Monitor, AppWindow } from 'lucide-react';

import {
  Badge,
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
import { ScreenChangeControls } from '../../screen-change/components/screen-change-controls.js';
import { ScreenVisionControls } from '../../screen-vision/components/screen-vision-controls.js';

export interface ScreenCapturePanelProps {
  readonly snapshot: DesktopScreenCaptureSnapshot;
  readonly screenChangeSnapshot?: DesktopScreenChangeSnapshot;
  readonly screenChangeCanStart?: boolean;
  readonly screenVisionSnapshot?: DesktopScreenVisionSnapshot;
  readonly screenVisionCanUnderstand?: boolean;
  readonly screenVisionCanScreenCode?: boolean;
  readonly screenVisionCanScreenDebug?: boolean;
  readonly screenVisionShowDisclosure?: boolean;
  readonly screenVisionCodingInstruction?: string;
  readonly screenVisionDebuggingInstruction?: string;
  readonly disabled?: boolean;
  readonly onOpenPicker: () => void;
  readonly onCancelPicker: () => void;
  readonly onSelectSource: (sourceId: string) => void;
  readonly onCapture: () => void;
  readonly onRecapture: () => void;
  readonly onClear: () => void;
  readonly onStartScreenChangeMonitoring?: () => void;
  readonly onStopScreenChangeMonitoring?: () => void;
  readonly onUnderstandScreen?: () => void;
  readonly onScreenCoding?: () => void;
  readonly onScreenDebugging?: () => void;
  readonly onScreenCodingInstructionChange?: (value: string) => void;
  readonly onScreenDebuggingInstructionChange?: (value: string) => void;
  readonly onAcknowledgeVisionDisclosure?: () => void;
  readonly onCancelVisionDisclosure?: () => void;
}

export function ScreenCapturePanel({
  snapshot,
  screenChangeSnapshot,
  screenChangeCanStart = false,
  screenVisionSnapshot,
  screenVisionCanUnderstand = false,
  screenVisionCanScreenCode = false,
  screenVisionCanScreenDebug = false,
  screenVisionShowDisclosure = false,
  screenVisionCodingInstruction = '',
  screenVisionDebuggingInstruction = '',
  disabled = false,
  onOpenPicker,
  onCancelPicker,
  onSelectSource,
  onCapture,
  onRecapture,
  onClear,
  onStartScreenChangeMonitoring,
  onStopScreenChangeMonitoring,
  onUnderstandScreen,
  onScreenCoding,
  onScreenDebugging,
  onScreenCodingInstructionChange,
  onScreenDebuggingInstructionChange,
  onAcknowledgeVisionDisclosure,
  onCancelVisionDisclosure,
}: ScreenCapturePanelProps) {
  const pickerOpen = snapshot.phase === 'listing' || snapshot.phase === 'selecting';
  const capturing = snapshot.phase === 'capturing';
  const screens = snapshot.sources.filter((source) => source.kind === 'screen');
  const windows = snapshot.sources.filter((source) => source.kind === 'window');
  const selected = snapshot.sources.find((source) => source.id === snapshot.selectedSourceId);
  const monitorSourceLabel =
    selected?.label ??
    snapshot.capture?.sourceLabel ??
    screenChangeSnapshot?.sourceLabel ??
    null;

  return (
    <section className="flex flex-col gap-2" aria-label="Screen capture">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled || capturing}
          onClick={() => {
            void onOpenPicker();
          }}
          aria-label="Capture screen or window"
          data-testid="screen-capture-open"
        >
          Screen capture
        </Button>
        {snapshot.capture ? (
          <>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={disabled || capturing}
              onClick={() => {
                void onRecapture();
              }}
              aria-label="Recapture selected source"
              data-testid="screen-capture-recapture"
            >
              Recapture
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={disabled || capturing}
              onClick={onClear}
              aria-label="Clear screen capture"
              data-testid="screen-capture-clear"
            >
              Clear capture
            </Button>
          </>
        ) : null}
        {capturing ? (
          <Badge variant="secondary" role="status">
            Capturing…
          </Badge>
        ) : null}
      </div>

      {snapshot.errorMessage ? (
        <p className="text-sm text-destructive" role="alert" data-testid="screen-capture-error">
          {snapshot.errorMessage}
        </p>
      ) : null}

      {snapshot.capture && snapshot.previewUrl ? (
        <div
          className="overflow-hidden rounded-lg border border-border bg-muted/20 p-2"
          data-testid="screen-capture-preview"
        >
          <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <Badge variant="outline">
              {snapshot.capture.sourceKind === 'screen' ? 'Screen' : 'Window'}
            </Badge>
            <span className="truncate" title={snapshot.capture.sourceLabel}>
              {snapshot.capture.sourceLabel}
            </span>
            <span>
              {snapshot.capture.width}×{snapshot.capture.height}
            </span>
          </div>
          <div className="flex max-h-40 items-center justify-center overflow-hidden">
            <img
              src={snapshot.previewUrl}
              alt={`Captured ${snapshot.capture.sourceKind}: ${snapshot.capture.sourceLabel}`}
              className="max-h-40 max-w-full object-contain"
            />
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">
            Kept in memory only for this session until you explicitly analyze it. Not saved to disk.
          </p>
          {screenVisionSnapshot &&
          onUnderstandScreen &&
          onAcknowledgeVisionDisclosure &&
          onCancelVisionDisclosure ? (
            <div className="mt-2 border-t border-border/60 pt-2">
              <ScreenVisionControls
                snapshot={screenVisionSnapshot}
                canUnderstand={screenVisionCanUnderstand}
                canScreenCode={screenVisionCanScreenCode}
                canScreenDebug={screenVisionCanScreenDebug}
                showDisclosure={screenVisionShowDisclosure}
                codingInstruction={screenVisionCodingInstruction}
                debuggingInstruction={screenVisionDebuggingInstruction}
                disabled={disabled || capturing}
                onUnderstand={onUnderstandScreen}
                onScreenCoding={onScreenCoding}
                onScreenDebugging={onScreenDebugging}
                onCodingInstructionChange={onScreenCodingInstructionChange}
                onDebuggingInstructionChange={onScreenDebuggingInstructionChange}
                onAcknowledgeAndContinue={onAcknowledgeVisionDisclosure}
                onCancelDisclosure={onCancelVisionDisclosure}
              />
            </div>
          ) : null}
        </div>
      ) : null}

      {screenChangeSnapshot && onStartScreenChangeMonitoring && onStopScreenChangeMonitoring ? (
        <ScreenChangeControls
          snapshot={screenChangeSnapshot}
          sourceLabel={monitorSourceLabel}
          canStart={screenChangeCanStart}
          disabled={disabled || capturing}
          onStart={onStartScreenChangeMonitoring}
          onStop={onStopScreenChangeMonitoring}
        />
      ) : null}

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
            <DialogTitle>Choose what to capture</DialogTitle>
            <DialogDescription>
              Select a screen or application window, then capture. Nothing is recorded until you
              capture.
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
                  ? `Capture ${selected.kind === 'screen' ? 'screen' : 'window'} ${selected.label}`
                  : 'Capture selected source'
              }
              data-testid="screen-capture-confirm"
            >
              Capture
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
                    ? 'flex w-full flex-col gap-1 rounded-md border-2 border-primary bg-primary/5 p-2 text-left'
                    : 'flex w-full flex-col gap-1 rounded-md border border-border bg-background p-2 text-left hover:bg-muted/40'
                }
                onClick={() => {
                  onSelect(source.id);
                }}
              >
                <div className="flex aspect-video items-center justify-center overflow-hidden rounded bg-muted/40">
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
