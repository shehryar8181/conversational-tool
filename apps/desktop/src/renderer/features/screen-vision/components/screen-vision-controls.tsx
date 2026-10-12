import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@project/ui';

import type { DesktopScreenVisionSnapshot } from '../../../../shared/types/screen-vision-types.js';

export interface ScreenVisionControlsProps {
  readonly snapshot: DesktopScreenVisionSnapshot;
  readonly canUnderstand: boolean;
  readonly showDisclosure: boolean;
  readonly disabled?: boolean;
  readonly onUnderstand: () => void;
  readonly onAcknowledgeAndUnderstand: () => void;
  readonly onCancelDisclosure: () => void;
}

function statusLabel(snapshot: DesktopScreenVisionSnapshot): string {
  switch (snapshot.phase) {
    case 'awaiting_consent':
      return 'Awaiting consent';
    case 'preparing':
      return 'Preparing image';
    case 'analyzing':
      return 'Analyzing screen';
    case 'ready':
      return 'Answer available';
    case 'error':
      return 'Analysis failed';
    case 'idle':
    default:
      return 'Ready to understand';
  }
}

export function ScreenVisionControls({
  snapshot,
  canUnderstand,
  showDisclosure,
  disabled = false,
  onUnderstand,
  onAcknowledgeAndUnderstand,
  onCancelDisclosure,
}: ScreenVisionControlsProps) {
  const analyzing = snapshot.phase === 'analyzing' || snapshot.phase === 'preparing';

  return (
    <div
      className="flex flex-col gap-1.5"
      data-testid="screen-vision-controls"
      aria-label="Screen vision understanding"
    >
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={disabled || !canUnderstand || analyzing}
          onClick={() => {
            void onUnderstand();
          }}
          aria-label="Understand captured screen"
          data-testid="screen-vision-understand"
        >
          Understand screen
        </Button>
        <Badge
          variant={snapshot.phase === 'ready' ? 'default' : 'secondary'}
          role="status"
          aria-live="polite"
          data-testid="screen-vision-status"
        >
          {analyzing ? 'Analyzing screen…' : statusLabel(snapshot)}
        </Badge>
      </div>

      <p className="text-[11px] text-muted-foreground" data-testid="screen-vision-help">
        Sends the current captured screenshot to the configured AI provider for a visual
        explanation. Not automatic — capture and consent are required.
      </p>

      {snapshot.errorMessage ? (
        <p className="text-xs text-destructive" role="alert" data-testid="screen-vision-error">
          {snapshot.errorMessage}
        </p>
      ) : null}

      <Dialog
        open={showDisclosure}
        onOpenChange={(open) => {
          if (!open) {
            onCancelDisclosure();
          }
        }}
      >
        <DialogContent className="max-w-md" data-testid="screen-vision-disclosure">
          <DialogHeader>
            <DialogTitle>Send screenshot for AI analysis?</DialogTitle>
            <DialogDescription>
              The selected screenshot will be transmitted to the configured AI provider so it can
              explain what is visible. Screen content may include sensitive information such as
              passwords, messages, financial data, or proprietary code.
            </DialogDescription>
          </DialogHeader>
          <Alert>
            <AlertTitle>Consent required</AlertTitle>
            <AlertDescription>
              Closing this dialog without confirming does not grant consent. Analysis does not run
              automatically when you capture a screen or when monitoring detects a change.
            </AlertDescription>
          </Alert>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={onCancelDisclosure}
              data-testid="screen-vision-disclosure-cancel"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => {
                void onAcknowledgeAndUnderstand();
              }}
              data-testid="screen-vision-disclosure-confirm"
            >
              Agree and analyze
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
