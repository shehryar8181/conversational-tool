import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Stack,
} from '@project/ui';

import type { DesktopAssistanceSnapshot } from '../../../../shared/types/assistance-types.js';
import type { DesktopTranscriptionSnapshot } from '../../../../shared/types/transcription-types.js';

export interface LiveAssistancePanelProps {
  readonly assistance: DesktopAssistanceSnapshot;
  readonly transcription: DesktopTranscriptionSnapshot;
  readonly statusLabel: string;
  readonly busy: boolean;
  readonly audioSourceLabel: string;
  readonly onSuggest: () => void;
  readonly onCopy: () => void;
  readonly onDismiss: () => void;
}

export function LiveAssistancePanel({
  assistance,
  transcription,
  statusLabel,
  busy,
  audioSourceLabel,
  onSuggest,
  onCopy,
  onDismiss,
}: LiveAssistancePanelProps) {
  const canSuggest =
    Boolean(transcription.streamId) &&
    transcription.streamPhase === 'ready' &&
    transcription.segments.length > 0 &&
    !busy &&
    assistance.phase !== 'generating' &&
    assistance.phase !== 'evaluating';
  // Manual suggest stays available during awaiting_continuation; the server
  // returns a clear insufficient-context error for unfinished utterances.

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-base">AI answer assistance</CardTitle>
          <Badge variant="outline" aria-live="polite">
            {statusLabel}
          </Badge>
        </div>
        <p className="text-xs text-muted-foreground">
          Active source: {audioSourceLabel}. Configure automatic suggestions in Settings.
        </p>
      </CardHeader>
      <CardContent>
        <Stack gap="md">
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" onClick={onSuggest} disabled={!canSuggest}>
              Suggest answer
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onCopy}
              disabled={!assistance.suggestion}
            >
              Copy
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={onDismiss}
              disabled={!assistance.suggestion && !assistance.errorMessage}
            >
              Clear
            </Button>
          </div>

          {assistance.errorMessage ? (
            <Alert variant="destructive" role="alert">
              <AlertTitle>Assistance issue</AlertTitle>
              <AlertDescription>{assistance.errorMessage}</AlertDescription>
            </Alert>
          ) : null}

          {assistance.phase === 'skipped' && !assistance.suggestion ? (
            <p className="text-sm text-muted-foreground" role="status">
              No suggestion was needed for the latest turn.
            </p>
          ) : null}

          {assistance.phase === 'awaiting_continuation' ? (
            <p className="text-sm text-muted-foreground" role="status">
              Waiting for the question to finish…
            </p>
          ) : null}

          {!assistance.suggestion &&
          !assistance.errorMessage &&
          assistance.phase !== 'skipped' &&
          assistance.phase !== 'generating' &&
          assistance.phase !== 'evaluating' &&
          assistance.phase !== 'awaiting_continuation' ? (
            <p className="text-sm text-muted-foreground" role="status">
              Capture a finalized transcript, then request a suggestion or enable automatic mode in
              Settings.
            </p>
          ) : null}

          {assistance.suggestion ? (
            <div
              className="rounded-md border bg-muted/30 p-3"
              role="region"
              aria-label="AI-generated answer"
            >
              <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <Badge variant="secondary">AI answer</Badge>
                <Badge variant="outline">{assistance.suggestion.triggerType}</Badge>
                {assistance.suggestion.automatic ? (
                  <Badge variant="outline">Automatic</Badge>
                ) : null}
                {assistance.suggestion.streaming ? (
                  <Badge variant="outline">Generating…</Badge>
                ) : null}
                {assistance.suggestion.requiresPersonalization ? (
                  <Badge variant="outline">Needs your details</Badge>
                ) : null}
                {assistance.suggestion.responseLanguage ? (
                  <span>Language: {assistance.suggestion.responseLanguage}</span>
                ) : null}
              </div>
              {assistance.suggestion.sourceQuestionText ? (
                <p className="mb-2 text-xs text-muted-foreground" aria-label="Source question">
                  For: {assistance.suggestion.sourceQuestionText}
                </p>
              ) : null}
              <p className="whitespace-pre-wrap text-sm text-foreground">
                {assistance.suggestion.suggestedReply}
              </p>
            </div>
          ) : null}
        </Stack>
      </CardContent>
    </Card>
  );
}
