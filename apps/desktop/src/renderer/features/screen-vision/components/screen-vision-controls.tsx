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
  Input,
  Label,
} from '@project/ui';

import type { DesktopScreenVisionSnapshot } from '../../../../shared/types/screen-vision-types.js';

export interface ScreenVisionControlsProps {
  readonly snapshot: DesktopScreenVisionSnapshot;
  readonly canUnderstand: boolean;
  readonly canScreenCode?: boolean;
  readonly canScreenDebug?: boolean;
  readonly showDisclosure: boolean;
  readonly codingInstruction?: string;
  readonly debuggingInstruction?: string;
  readonly disabled?: boolean;
  readonly onUnderstand: () => void;
  readonly onScreenCoding?: () => void;
  readonly onScreenDebugging?: () => void;
  readonly onCodingInstructionChange?: (value: string) => void;
  readonly onDebuggingInstructionChange?: (value: string) => void;
  readonly onAcknowledgeAndContinue: () => void;
  /** @deprecated Prefer onAcknowledgeAndContinue */
  readonly onAcknowledgeAndUnderstand?: () => void;
  readonly onCancelDisclosure: () => void;
}

function statusLabel(snapshot: DesktopScreenVisionSnapshot): string {
  switch (snapshot.phase) {
    case 'awaiting_consent':
      return 'Awaiting consent';
    case 'preparing':
      return 'Preparing image';
    case 'analyzing':
      if (snapshot.pendingAction === 'coding') {
        return 'Solving coding problem';
      }
      if (snapshot.pendingAction === 'debugging') {
        return 'Diagnosing screen';
      }
      return 'Analyzing screen';
    case 'ready':
      return 'Answer available';
    case 'error':
      if (snapshot.pendingAction === 'coding') {
        return 'Coding assistance failed';
      }
      if (snapshot.pendingAction === 'debugging') {
        return 'Debugging assistance failed';
      }
      return 'Analysis failed';
    case 'idle':
    default:
      return 'Ready';
  }
}

function analyzingLabel(pendingAction: DesktopScreenVisionSnapshot['pendingAction']): string {
  if (pendingAction === 'coding') {
    return 'Solving coding problem…';
  }
  if (pendingAction === 'debugging') {
    return 'Diagnosing screen…';
  }
  return 'Analyzing screen…';
}

function disclosureCopy(purpose: DesktopScreenVisionSnapshot['pendingAction']): {
  title: string;
  description: string;
  confirm: string;
} {
  if (purpose === 'coding') {
    return {
      title: 'Send screenshot for coding assistance?',
      description:
        'The selected screenshot will be transmitted to the configured AI provider so it can help solve or implement the visible coding task. Screen content may include sensitive information such as passwords, messages, financial data, or proprietary code.',
      confirm: 'Agree and solve',
    };
  }
  if (purpose === 'debugging') {
    return {
      title: 'Send screenshot for debugging assistance?',
      description:
        'The selected screenshot will be transmitted to the configured AI provider so it can diagnose the visible failure. Screen content may include sensitive information such as passwords, messages, financial data, or proprietary code.',
      confirm: 'Agree and diagnose',
    };
  }
  return {
    title: 'Send screenshot for AI analysis?',
    description:
      'The selected screenshot will be transmitted to the configured AI provider so it can explain what is visible. Screen content may include sensitive information such as passwords, messages, financial data, or proprietary code.',
    confirm: 'Agree and analyze',
  };
}

export function ScreenVisionControls({
  snapshot,
  canUnderstand,
  canScreenCode = canUnderstand,
  canScreenDebug = canUnderstand,
  showDisclosure,
  codingInstruction = '',
  debuggingInstruction = '',
  disabled = false,
  onUnderstand,
  onScreenCoding,
  onScreenDebugging,
  onCodingInstructionChange,
  onDebuggingInstructionChange,
  onAcknowledgeAndContinue,
  onAcknowledgeAndUnderstand,
  onCancelDisclosure,
}: ScreenVisionControlsProps) {
  const analyzing = snapshot.phase === 'analyzing' || snapshot.phase === 'preparing';
  const acknowledge = onAcknowledgeAndContinue ?? onAcknowledgeAndUnderstand;
  const disclosurePurpose = snapshot.pendingAction ?? 'understand';
  const disclosure = disclosureCopy(disclosurePurpose);

  return (
    <div
      className="flex flex-col gap-1.5"
      data-testid="screen-vision-controls"
      aria-label="Screen vision, coding, and debugging assistance"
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
        {onScreenCoding ? (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={disabled || !canScreenCode || analyzing}
            onClick={() => {
              void onScreenCoding();
            }}
            aria-label="Solve coding problem from captured screen"
            data-testid="screen-vision-coding"
          >
            Solve coding problem
          </Button>
        ) : null}
        {onScreenDebugging ? (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={disabled || !canScreenDebug || analyzing}
            onClick={() => {
              void onScreenDebugging();
            }}
            aria-label="Diagnose failure from captured screen"
            data-testid="screen-vision-debugging"
          >
            Diagnose screen
          </Button>
        ) : null}
        <Badge
          variant={snapshot.phase === 'ready' ? 'default' : 'secondary'}
          role="status"
          aria-live="polite"
          data-testid="screen-vision-status"
        >
          {analyzing ? analyzingLabel(snapshot.pendingAction) : statusLabel(snapshot)}
        </Badge>
      </div>

      {onScreenCoding && onCodingInstructionChange ? (
        <div className="flex flex-col gap-1">
          <Label htmlFor="screen-coding-instruction" className="text-[11px] text-muted-foreground">
            Optional coding instruction
          </Label>
          <Input
            id="screen-coding-instruction"
            value={codingInstruction}
            onChange={(event) => {
              onCodingInstructionChange(event.target.value);
            }}
            placeholder="e.g. Solve in Python using the visible signature"
            disabled={disabled || analyzing}
            className="h-8 text-xs"
            maxLength={1_500}
            aria-label="Optional coding instruction for the captured screenshot"
            data-testid="screen-vision-coding-instruction"
          />
        </div>
      ) : null}

      {onScreenDebugging && onDebuggingInstructionChange ? (
        <div className="flex flex-col gap-1">
          <Label
            htmlFor="screen-debugging-instruction"
            className="text-[11px] text-muted-foreground"
          >
            Optional debugging instruction
          </Label>
          <Input
            id="screen-debugging-instruction"
            value={debuggingInstruction}
            onChange={(event) => {
              onDebuggingInstructionChange(event.target.value);
            }}
            placeholder="e.g. Why is this stack trace failing?"
            disabled={disabled || analyzing}
            className="h-8 text-xs"
            maxLength={1_500}
            aria-label="Optional debugging instruction for the captured screenshot"
            data-testid="screen-vision-debugging-instruction"
          />
        </div>
      ) : null}

      <p className="text-[11px] text-muted-foreground" data-testid="screen-vision-help">
        Sends the current captured screenshot to the configured AI provider. Not automatic —
        capture and consent are required. Coding and debugging assistance reuse interview-mode
        policies for this request only and do not change your saved conversation mode.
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
            <DialogTitle>{disclosure.title}</DialogTitle>
            <DialogDescription>{disclosure.description}</DialogDescription>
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
                void acknowledge?.();
              }}
              data-testid="screen-vision-disclosure-confirm"
            >
              {disclosure.confirm}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
