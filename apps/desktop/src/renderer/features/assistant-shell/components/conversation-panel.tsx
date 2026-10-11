import { useEffect, useRef } from 'react';

import type { RealtimeClientSnapshot } from '@project/realtime/browser';
import { Badge, Button, Card, CardContent, Stack } from '@project/ui';

import type { DesktopAssistanceSnapshot } from '../../../../shared/types/assistance-types.js';
import type { DesktopTranscriptionSnapshot } from '../../../../shared/types/transcription-types.js';

export interface ConversationPanelProps {
  readonly realtimeSnapshot: RealtimeClientSnapshot;
  readonly transcription: DesktopTranscriptionSnapshot;
  readonly assistance: DesktopAssistanceSnapshot;
  readonly transcriptionStatusLabel: string;
  readonly assistanceStatusLabel: string;
  readonly audioSourceLabel: string;
  readonly busy: boolean;
  readonly onStart: () => void;
  readonly onStop: () => void;
  readonly onClear: () => void;
  readonly onSuggest: () => void;
  readonly onCopy: () => void;
}

/**
 * Chat-first Assistant surface: finalized turns, one provisional preview, and AI answers.
 * Source labels reflect the selected capture stream only — not speaker diarization.
 */
export function ConversationPanel({
  realtimeSnapshot,
  transcription,
  assistance,
  transcriptionStatusLabel,
  assistanceStatusLabel,
  audioSourceLabel,
  busy,
  onStart,
  onStop,
  onClear,
  onSuggest,
  onCopy,
}: ConversationPanelProps) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const stickToBottomRef = useRef(true);
  const transportReady = realtimeSnapshot.phase === 'connected';
  const listening =
    transcription.recording ||
    transcription.streamPhase === 'starting' ||
    transcription.streamPhase === 'ready' ||
    transcription.capturePhase === 'requesting-permission' ||
    transcription.capturePhase === 'starting' ||
    transcription.capturePhase === 'stopping';

  const canSuggest =
    Boolean(transcription.streamId) &&
    transcription.streamPhase === 'ready' &&
    transcription.segments.length > 0 &&
    !busy &&
    assistance.phase !== 'generating' &&
    assistance.phase !== 'evaluating';

  const history = assistance.answerHistory;
  const liveSuggestion =
    assistance.suggestion &&
    !history.some((item) => item.suggestionId === assistance.suggestion?.suggestionId)
      ? assistance.suggestion
      : null;

  useEffect(() => {
    const node = scrollerRef.current;
    if (!node || !stickToBottomRef.current) {
      return;
    }
    node.scrollTop = node.scrollHeight;
  }, [
    transcription.segments,
    transcription.partialText,
    assistance.answerHistory,
    assistance.suggestion?.suggestedReply,
    assistance.phase,
  ]);

  return (
    <Card className="flex min-h-0 flex-1 flex-col">
      <CardContent className="flex min-h-0 flex-1 flex-col gap-3 pt-4">
        <div className="flex flex-wrap items-center gap-2" role="status" aria-live="polite">
          <Badge variant={listening ? 'default' : 'outline'}>
            {listening ? 'Listening' : 'Stopped'}
          </Badge>
          <Badge variant="secondary">{transcriptionStatusLabel}</Badge>
          <Badge variant="outline">
            {realtimeSnapshot.phase === 'connected' ? 'Connected' : realtimeSnapshot.phase}
          </Badge>
          <Badge variant="outline" title="Selected audio source (not speaker identity)">
            Source: {audioSourceLabel}
          </Badge>
          {assistance.phase !== 'idle' && assistance.phase !== 'completed' ? (
            <Badge variant="secondary">{assistanceStatusLabel}</Badge>
          ) : null}
        </div>

        <div
          ref={scrollerRef}
          className="min-h-40 flex-1 overflow-auto rounded-lg border border-border bg-muted/15 px-3 py-3"
          aria-label="Conversation"
          onScroll={(event) => {
            const el = event.currentTarget;
            const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
            stickToBottomRef.current = distance < 48;
          }}
        >
          {transcription.segments.length === 0 &&
          !transcription.partialText &&
          history.length === 0 &&
          !liveSuggestion ? (
            <p className="text-sm text-muted-foreground" role="status">
              Start listening to capture speech. Finalized turns and AI answers appear here. The app
              listens to one selected source at a time and does not identify individual speakers.
            </p>
          ) : (
            <Stack gap="sm">
              {transcription.segments.map((segment) => (
                <div
                  key={segment.segmentId}
                  className="max-w-[92%] rounded-lg border border-border bg-background px-3 py-2 text-sm"
                  data-testid="chat-incoming-turn"
                >
                  <p className="mb-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                    Captured audio
                  </p>
                  <p className="text-foreground">{segment.text}</p>
                  {segment.language ? (
                    <p className="mt-1 text-xs text-muted-foreground">{segment.language}</p>
                  ) : null}
                </div>
              ))}

              {transcription.partialText ? (
                <div
                  className="max-w-[92%] rounded-lg border border-dashed border-border bg-muted/40 px-3 py-2 text-sm italic text-muted-foreground"
                  aria-label="Active transcription preview"
                  data-testid="chat-partial-preview"
                >
                  <p className="mb-1 text-[10px] font-medium uppercase tracking-wide not-italic">
                    Live preview
                  </p>
                  <p>{transcription.partialText}</p>
                </div>
              ) : null}

              {history.map((answer) => (
                <div
                  key={answer.suggestionId}
                  className="ml-auto max-w-[92%] rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 text-sm"
                  data-testid="chat-answer"
                  role="region"
                  aria-label="AI-generated answer"
                >
                  <p className="mb-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                    AI answer
                    {answer.automatic ? ' · Automatic' : ' · Manual'}
                  </p>
                  <p className="whitespace-pre-wrap text-foreground">{answer.suggestedReply}</p>
                </div>
              ))}

              {liveSuggestion ? (
                <div
                  className="ml-auto max-w-[92%] rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 text-sm"
                  data-testid="chat-answer-live"
                  role="region"
                  aria-label="AI-generated answer"
                >
                  <p className="mb-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                    AI answer
                    {liveSuggestion.streaming ? ' · Generating…' : ''}
                  </p>
                  <p className="whitespace-pre-wrap text-foreground">
                    {liveSuggestion.suggestedReply || '…'}
                  </p>
                </div>
              ) : null}
            </Stack>
          )}
        </div>

        {transcription.errorMessage ? (
          <p className="text-sm text-destructive" role="alert">
            {transcription.errorMessage}
          </p>
        ) : null}
        {assistance.errorMessage ? (
          <p className="text-sm text-destructive" role="alert">
            {assistance.errorMessage}
          </p>
        ) : null}

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            onClick={onStart}
            disabled={!transportReady || listening}
            aria-label="Start listening"
          >
            Start listening
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onStop}
            disabled={!listening && transcription.streamPhase === 'idle'}
            aria-label="Stop listening"
          >
            Stop listening
          </Button>
          <Button type="button" size="sm" onClick={onSuggest} disabled={!canSuggest}>
            Suggest answer
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onCopy}
            disabled={!assistance.suggestion && history.length === 0}
          >
            Copy
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={onClear}
            disabled={
              transcription.segments.length === 0 &&
              !transcription.partialText &&
              history.length === 0 &&
              !assistance.suggestion &&
              !assistance.errorMessage
            }
            aria-label="Clear conversation"
          >
            Clear
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          Clear removes the current in-memory conversation only. Nothing is saved to disk.
        </p>
      </CardContent>
    </Card>
  );
}
