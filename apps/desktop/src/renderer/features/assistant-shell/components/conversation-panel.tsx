import { useEffect, useRef, useState } from 'react';

import type { RealtimeClientSnapshot } from '@project/realtime/browser';
import { Badge, Button, Card, CardContent } from '@project/ui';

import type { DesktopAssistanceSnapshot } from '../../../../shared/types/assistance-types.js';
import type { DesktopConversationSessionSnapshot } from '../../../../shared/types/conversation-session-types.js';
import type { DesktopScreenCaptureSnapshot } from '../../../../shared/types/screen-capture-types.js';
import type { DesktopScreenChangeSnapshot } from '../../../../shared/types/screen-change-types.js';
import type { DesktopLanguageBarrierSnapshot } from '../../../../shared/types/language-barrier-types.js';
import type { DesktopScreenVisionSnapshot } from '../../../../shared/types/screen-vision-types.js';
import type { DesktopTranscriptionSnapshot } from '../../../../shared/types/transcription-types.js';
import { LanguageBarrierPanel } from '../../language-barrier/components/language-barrier-panel.js';
import { ScreenCapturePanel } from '../../screen-capture/components/screen-capture-panel.js';
import { buildActiveTranscriptionDisplay } from './active-transcription-display.js';

export interface ConversationPanelProps {
  readonly realtimeSnapshot: RealtimeClientSnapshot;
  readonly transcription: DesktopTranscriptionSnapshot;
  readonly assistance: DesktopAssistanceSnapshot;
  readonly transcriptionStatusLabel: string;
  readonly assistanceStatusLabel: string;
  readonly conversationSessionSnapshot: DesktopConversationSessionSnapshot;
  readonly conversationSessionStatusLabel: string;
  readonly audioSourceLabel: string;
  readonly screenCaptureSnapshot: DesktopScreenCaptureSnapshot;
  readonly screenChangeSnapshot: DesktopScreenChangeSnapshot;
  readonly screenChangeCanStart: boolean;
  readonly screenVisionSnapshot: DesktopScreenVisionSnapshot;
  readonly screenVisionCanUnderstand: boolean;
  readonly screenVisionCanScreenCode: boolean;
  readonly screenVisionCanScreenDebug: boolean;
  readonly screenVisionShowDisclosure: boolean;
  readonly screenVisionCodingInstruction: string;
  readonly screenVisionDebuggingInstruction: string;
  readonly busy: boolean;
  readonly onStart: () => void;
  readonly onStop: () => void;
  readonly onClear: () => void;
  readonly onNewSession: () => void;
  readonly onSuggest: () => void;
  readonly onMeetingSummary?: () => void;
  readonly onMeetingActionItems?: () => void;
  readonly onClientClarifyRequirements?: () => void;
  readonly onClientFollowUpDraft?: () => void;
  readonly onCopy: () => void;
  readonly onOpenScreenCapture: () => void;
  readonly onCancelScreenCapturePicker: () => void;
  readonly onSelectScreenCaptureSource: (sourceId: string) => void;
  readonly onCaptureScreen: () => void;
  readonly onRecaptureScreen: () => void;
  readonly onClearScreenCapture: () => void;
  readonly onStartScreenChangeMonitoring: () => void;
  readonly onStopScreenChangeMonitoring: () => void;
  readonly onUnderstandScreen: () => void;
  readonly onScreenCoding: () => void;
  readonly onScreenDebugging: () => void;
  readonly onScreenCodingInstructionChange: (value: string) => void;
  readonly onScreenDebuggingInstructionChange: (value: string) => void;
  readonly onAcknowledgeVisionDisclosure: () => void;
  readonly onCancelVisionDisclosure: () => void;
  readonly languageBarrierSnapshot: DesktopLanguageBarrierSnapshot;
  readonly onLanguageBarrierPause: () => void;
  readonly onLanguageBarrierResume: () => void;
  readonly onLanguageBarrierStop: () => void;
  readonly onLanguageBarrierSourceChange: (language: string) => void;
  readonly onLanguageBarrierComprehensionChange: (language: string) => void;
  readonly onLanguageBarrierReplyChange: (language: string) => void;
  readonly onLanguageBarrierTranslateLatest: () => void;
  readonly onLanguageBarrierRetry: (segmentId: string) => void;
  readonly onLanguageBarrierSuggestReply: (instruction: string, segmentId?: string | null) => void;
  readonly onLanguageBarrierClearSuggestedReply: () => void;
  readonly onLanguageBarrierCopyText: (text: string) => void;
}

/**
 * Assistant surface with two replace-in-place panels: transcription and answer.
 * The transcription panel scrolls long logical utterances; it does not delete earlier clauses.
 */
export function ConversationPanel({
  realtimeSnapshot,
  transcription,
  assistance,
  transcriptionStatusLabel,
  assistanceStatusLabel,
  conversationSessionSnapshot,
  conversationSessionStatusLabel,
  audioSourceLabel,
  screenCaptureSnapshot,
  screenChangeSnapshot,
  screenChangeCanStart,
  screenVisionSnapshot,
  screenVisionCanUnderstand,
  screenVisionCanScreenCode,
  screenVisionCanScreenDebug,
  screenVisionShowDisclosure,
  screenVisionCodingInstruction,
  screenVisionDebuggingInstruction,
  busy,
  onStart,
  onStop,
  onClear,
  onNewSession,
  onSuggest,
  onMeetingSummary,
  onMeetingActionItems,
  onClientClarifyRequirements,
  onClientFollowUpDraft,
  onCopy,
  onOpenScreenCapture,
  onCancelScreenCapturePicker,
  onSelectScreenCaptureSource,
  onCaptureScreen,
  onRecaptureScreen,
  onClearScreenCapture,
  onStartScreenChangeMonitoring,
  onStopScreenChangeMonitoring,
  onUnderstandScreen,
  onScreenCoding,
  onScreenDebugging,
  onScreenCodingInstructionChange,
  onScreenDebuggingInstructionChange,
  onAcknowledgeVisionDisclosure,
  onCancelVisionDisclosure,
  languageBarrierSnapshot,
  onLanguageBarrierPause,
  onLanguageBarrierResume,
  onLanguageBarrierStop,
  onLanguageBarrierSourceChange,
  onLanguageBarrierComprehensionChange,
  onLanguageBarrierReplyChange,
  onLanguageBarrierTranslateLatest,
  onLanguageBarrierRetry,
  onLanguageBarrierSuggestReply,
  onLanguageBarrierClearSuggestedReply,
  onLanguageBarrierCopyText,
}: ConversationPanelProps) {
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

  const [turnStartSegmentIndex, setTurnStartSegmentIndex] = useState(0);
  const completedBoundaryRef = useRef<number | null>(null);
  const transcriptBoxRef = useRef<HTMLDivElement | null>(null);
  const stickToBottomRef = useRef(true);

  useEffect(() => {
    if (assistance.phase === 'completed' || assistance.phase === 'skipped') {
      completedBoundaryRef.current = transcription.segments.length;
    }
  }, [assistance.phase, transcription.segments.length]);

  useEffect(() => {
    if (transcription.segments.length === 0 && !transcription.partialText) {
      setTurnStartSegmentIndex(0);
      completedBoundaryRef.current = null;
      return;
    }
    const boundary = completedBoundaryRef.current;
    if (boundary === null) {
      return;
    }
    const hasNewFinal = transcription.segments.length > boundary;
    const hasNewPartial =
      Boolean(transcription.partialText) && transcription.segments.length >= boundary;
    if (hasNewFinal || hasNewPartial) {
      setTurnStartSegmentIndex(boundary);
      completedBoundaryRef.current = null;
    }
  }, [transcription.segments.length, transcription.partialText]);

  const transcriptText = buildActiveTranscriptionDisplay({
    segments: transcription.segments,
    partialText: transcription.partialText,
    turnStartSegmentIndex,
  });
  const isLive = Boolean(transcription.partialText);
  const answer = assistance.suggestion;
  const answerGenerating =
    assistance.phase === 'generating' ||
    assistance.phase === 'evaluating' ||
    assistance.phase === 'awaiting_continuation' ||
    Boolean(answer?.streaming);

  useEffect(() => {
    const el = transcriptBoxRef.current;
    if (!el || !stickToBottomRef.current) {
      return;
    }
    el.scrollTop = el.scrollHeight;
  }, [transcriptText]);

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
          <Badge
            variant={conversationSessionSnapshot.phase === 'active' ? 'secondary' : 'outline'}
            title={`Conversation session ${conversationSessionSnapshot.conversationSessionId || 'pending'}`}
            data-testid="conversation-session-status"
          >
            {conversationSessionStatusLabel}
          </Badge>
        </div>

        <section className="flex min-h-0 flex-1 flex-col gap-1" aria-label="Transcription">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-muted-foreground">Transcription</p>
            {isLive ? (
              <Badge variant="outline" className="text-[10px]">
                Live
              </Badge>
            ) : null}
          </div>
          <div
            ref={transcriptBoxRef}
            className="min-h-28 flex-1 overflow-auto rounded-lg border border-border bg-muted/20 px-3 py-3"
            aria-label="Transcription text"
            data-testid="transcription-box"
            onScroll={(event) => {
              const el = event.currentTarget;
              const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
              stickToBottomRef.current = distanceFromBottom < 48;
            }}
          >
            {transcriptText ? (
              <p
                dir="auto"
                className={
                  isLive
                    ? 'whitespace-pre-wrap break-words text-sm italic text-muted-foreground'
                    : 'whitespace-pre-wrap break-words text-sm text-foreground'
                }
              >
                {transcriptText}
              </p>
            ) : (
              <p className="text-sm text-muted-foreground" role="status">
                Captured speech appears here. Long questions scroll; a new question replaces the
                previous turn after it is answered.
              </p>
            )}
          </div>
        </section>

        <LanguageBarrierPanel
          snapshot={languageBarrierSnapshot}
          busy={busy}
          onPause={onLanguageBarrierPause}
          onResume={onLanguageBarrierResume}
          onStop={onLanguageBarrierStop}
          onSourceLanguageChange={onLanguageBarrierSourceChange}
          onComprehensionLanguageChange={onLanguageBarrierComprehensionChange}
          onReplyLanguageChange={onLanguageBarrierReplyChange}
          onTranslateLatest={onLanguageBarrierTranslateLatest}
          onRetry={onLanguageBarrierRetry}
          onSuggestReply={onLanguageBarrierSuggestReply}
          onClearSuggestedReply={onLanguageBarrierClearSuggestedReply}
          onCopyText={onLanguageBarrierCopyText}
        />

        <section className="flex min-h-0 flex-1 flex-col gap-1" aria-label="AI answer">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-muted-foreground">Answer</p>
            {answerGenerating ? (
              <Badge variant="outline" className="text-[10px]">
                {assistanceStatusLabel}
              </Badge>
            ) : answer?.automatic ? (
              <Badge variant="outline" className="text-[10px]">
                Automatic
              </Badge>
            ) : null}
          </div>
          <div
            className="min-h-28 flex-1 overflow-auto rounded-lg border border-primary/15 bg-primary/5 px-3 py-3"
            aria-label="AI-generated answer"
            data-testid="answer-box"
            role="region"
          >
            {answer?.suggestedReply ? (
              <div className="space-y-2">
                {answer.sourceQuestionText ? (
                  <p
                    dir="auto"
                    className="whitespace-pre-wrap break-words text-xs text-muted-foreground"
                    data-testid="answer-source-question"
                  >
                    Q: {answer.sourceQuestionText}
                  </p>
                ) : null}
                <p dir="auto" className="whitespace-pre-wrap break-words text-sm text-foreground">
                  {answer.suggestedReply}
                </p>
              </div>
            ) : answerGenerating ? (
              <p className="text-sm italic text-muted-foreground" role="status">
                Generating answer…
              </p>
            ) : (
              <p className="text-sm text-muted-foreground" role="status">
                Suggested answers appear here. A new answer replaces the previous one.
              </p>
            )}
          </div>
        </section>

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

        <ScreenCapturePanel
          snapshot={screenCaptureSnapshot}
          screenChangeSnapshot={screenChangeSnapshot}
          screenChangeCanStart={screenChangeCanStart}
          screenVisionSnapshot={screenVisionSnapshot}
          screenVisionCanUnderstand={screenVisionCanUnderstand}
          screenVisionCanScreenCode={screenVisionCanScreenCode}
          screenVisionCanScreenDebug={screenVisionCanScreenDebug}
          screenVisionShowDisclosure={screenVisionShowDisclosure}
          screenVisionCodingInstruction={screenVisionCodingInstruction}
          screenVisionDebuggingInstruction={screenVisionDebuggingInstruction}
          onOpenPicker={onOpenScreenCapture}
          onCancelPicker={onCancelScreenCapturePicker}
          onSelectSource={onSelectScreenCaptureSource}
          onCapture={onCaptureScreen}
          onRecapture={onRecaptureScreen}
          onClear={onClearScreenCapture}
          onStartScreenChangeMonitoring={onStartScreenChangeMonitoring}
          onStopScreenChangeMonitoring={onStopScreenChangeMonitoring}
          onUnderstandScreen={onUnderstandScreen}
          onScreenCoding={onScreenCoding}
          onScreenDebugging={onScreenDebugging}
          onScreenCodingInstructionChange={onScreenCodingInstructionChange}
          onScreenDebuggingInstructionChange={onScreenDebuggingInstructionChange}
          onAcknowledgeVisionDisclosure={onAcknowledgeVisionDisclosure}
          onCancelVisionDisclosure={onCancelVisionDisclosure}
        />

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
          {assistance.conversationMode === 'meeting' ? (
            <>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={onMeetingSummary}
                disabled={!canSuggest || !onMeetingSummary}
                aria-label="Summarize meeting discussion"
              >
                Summarize meeting
              </Button>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={onMeetingActionItems}
                disabled={!canSuggest || !onMeetingActionItems}
                aria-label="Extract meeting action items"
              >
                Action items
              </Button>
            </>
          ) : null}
          {assistance.conversationMode === 'client_call' ? (
            <>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={onClientClarifyRequirements}
                disabled={!canSuggest || !onClientClarifyRequirements}
                aria-label="Clarify client requirements"
              >
                Clarify requirements
              </Button>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={onClientFollowUpDraft}
                disabled={!canSuggest || !onClientFollowUpDraft}
                aria-label="Draft client follow-up"
              >
                Follow-up draft
              </Button>
            </>
          ) : null}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onCopy}
            disabled={!answer?.suggestedReply}
          >
            Copy
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={onClear}
            disabled={
              !transcriptText && !answer && !transcription.errorMessage && !assistance.errorMessage
            }
            aria-label="Clear panels"
          >
            Clear
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onNewSession}
            disabled={conversationSessionSnapshot.phase === 'resetting' || busy}
            aria-label="Start a new conversation session"
            data-testid="conversation-new-session"
          >
            New session
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
