import { useEffect, useRef, useState } from 'react';
import {
  AudioLines,
  Copy,
  Eraser,
  ListChecks,
  MessageSquarePlus,
  Mic,
  NotebookPen,
  Radio,
  ScreenShare,
  ScrollText,
  Sparkles,
  Square,
  Wifi,
  WifiOff,
  ClipboardList,
} from 'lucide-react';

import type { RealtimeClientSnapshot } from '@project/realtime/browser';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@project/ui';

import { CueMark } from '../../../brand/cue-mark.js';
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
import { spokenAnswerMismatchesVisibleQuestion } from '../../assistance/lib/suggestion-matches-transcript.js';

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
  readonly liveScreenEnabled: boolean;
  readonly liveScreenStatusLabel: string;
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
  readonly onToggleLiveScreen: () => void;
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

function Waveform({ idle = false }: { readonly idle?: boolean }) {
  return (
    <span className="cue-wave" data-idle={idle} aria-hidden="true">
      <span />
      <span />
      <span />
      <span />
      <span />
    </span>
  );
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
  liveScreenEnabled,
  liveScreenStatusLabel,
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
  onToggleLiveScreen,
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
  const boundaryCapturedRef = useRef(false);
  const generationStartCountRef = useRef<number | null>(null);
  const transcriptBoxRef = useRef<HTMLDivElement | null>(null);
  const stickToBottomRef = useRef(true);

  useEffect(() => {
    const working =
      assistance.phase === 'generating' ||
      assistance.phase === 'evaluating' ||
      assistance.phase === 'awaiting_continuation';
    if (working && generationStartCountRef.current === null) {
      generationStartCountRef.current = transcription.segments.length;
    }
    const settled = assistance.phase === 'completed' || assistance.phase === 'skipped';
    if (!settled) {
      boundaryCapturedRef.current = false;
      if (!working) {
        generationStartCountRef.current = null;
      }
      return;
    }
    // Segments that arrived while the previous answer was generating belong to the
    // next question. Do not fold them into the turn that answer already covered.
    if (!boundaryCapturedRef.current) {
      completedBoundaryRef.current =
        generationStartCountRef.current ?? transcription.segments.length;
      boundaryCapturedRef.current = true;
      generationStartCountRef.current = null;
    }
  }, [assistance.phase, transcription.segments.length]);

  useEffect(() => {
    if (transcription.segments.length === 0 && !transcription.partialText) {
      setTurnStartSegmentIndex(0);
      completedBoundaryRef.current = null;
      boundaryCapturedRef.current = false;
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
  const answer = spokenAnswerMismatchesVisibleQuestion(assistance.suggestion, transcriptText)
    ? null
    : assistance.suggestion;
  const answerGenerating =
    assistance.phase === 'generating' ||
    assistance.phase === 'evaluating' ||
    assistance.phase === 'awaiting_continuation' ||
    Boolean(answer?.streaming);
  const canStopLingeringStream =
    !listening &&
    (transcription.streamPhase === 'error' || transcription.streamPhase === 'stopping');
  const showTranscriptionStatus =
    transcriptionStatusLabel !== 'Idle' &&
    transcriptionStatusLabel !== 'Stopped' &&
    transcriptionStatusLabel !== 'Recording';

  useEffect(() => {
    const el = transcriptBoxRef.current;
    if (!el || !stickToBottomRef.current) {
      return;
    }
    el.scrollTop = el.scrollHeight;
  }, [transcriptText]);

  return (
    <TooltipProvider>
      <div className="cue-rise flex min-h-0 flex-1 flex-col gap-2.5">
        <div className="-mx-3 flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto px-3">
          <div
            className="cue-scroll-x -mx-3 flex shrink-0 items-center gap-1.5 px-3"
            role="status"
            aria-live="polite"
          >
            <span className="cue-chip" data-tone={listening ? 'live' : undefined}>
              <span className="cue-dot" data-pulse={listening} />
              {listening ? 'Listening' : 'Stopped'}
            </span>
            {showTranscriptionStatus ? (
              <span className="cue-chip">{transcriptionStatusLabel}</span>
            ) : null}
            <span className="cue-chip" data-tone={transportReady ? 'ok' : 'warn'}>
              {transportReady ? <Wifi aria-hidden="true" /> : <WifiOff aria-hidden="true" />}
              {transportReady ? 'Connected' : realtimeSnapshot.phase}
            </span>
            <span className="cue-chip" title="Selected audio source (not speaker identity)">
              <Radio aria-hidden="true" />
              <span className="sr-only">Source: </span>
              {audioSourceLabel}
            </span>
            {assistance.phase !== 'idle' && assistance.phase !== 'completed' ? (
              <span className="cue-chip" data-tone="brand">
                {assistanceStatusLabel}
              </span>
            ) : null}
            <span
              className="cue-chip"
              data-tone={conversationSessionSnapshot.phase === 'active' ? 'brand' : undefined}
              title={`Conversation session ${conversationSessionSnapshot.conversationSessionId || 'pending'}`}
              data-testid="conversation-session-status"
            >
              {conversationSessionStatusLabel}
            </span>
          </div>

          <section
            className="cue-surface flex min-h-24 flex-1 flex-col overflow-hidden"
            aria-label="Transcription"
          >
            <div className="flex items-center justify-between gap-2 px-3.5 pt-3 pb-1.5">
              <div className="flex items-center gap-2 text-muted-foreground">
                <AudioLines className="size-3.5" aria-hidden="true" />
                <p className="cue-label">Transcription</p>
              </div>
              {isLive ? (
                <span className="cue-chip h-5 px-2 text-[10px]" data-tone="live">
                  <Waveform />
                  Live
                </span>
              ) : listening ? (
                <span className="text-signal" aria-hidden="true">
                  <Waveform idle />
                </span>
              ) : null}
            </div>
            <div
              ref={transcriptBoxRef}
              className="min-h-0 flex-1 overflow-auto px-3.5 pb-3"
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
                      ? 'text-[13.5px] leading-relaxed break-words whitespace-pre-wrap text-foreground/75'
                      : 'text-[13.5px] leading-relaxed break-words whitespace-pre-wrap text-foreground'
                  }
                >
                  {transcriptText}
                  {isLive ? <span className="cue-caret" aria-hidden="true" /> : null}
                </p>
              ) : (
                <p className="text-[13px] leading-relaxed text-muted-foreground" role="status">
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

          <section
            className="cue-answer flex min-h-36 flex-[1.6] flex-col overflow-hidden"
            data-generating={answerGenerating}
            aria-label="AI answer"
          >
            <div className="flex items-center justify-between gap-2 px-3.5 pt-3 pb-1.5">
              <div className="flex items-center gap-2">
                <CueMark variant="glyph" className="size-3.5 text-primary" />
                <p className="cue-label">Answer</p>
                {answerGenerating ? (
                  <span className="cue-chip h-5 px-2 text-[10px]" data-tone="brand">
                    {assistanceStatusLabel}
                  </span>
                ) : answer?.automatic ? (
                  <span className="cue-chip h-5 px-2 text-[10px]">Automatic</span>
                ) : null}
              </div>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    className="cue-icon-btn"
                    data-size="sm"
                    onClick={onCopy}
                    disabled={!answer?.suggestedReply}
                    aria-label="Copy"
                  >
                    <Copy aria-hidden="true" />
                  </button>
                </TooltipTrigger>
                <TooltipContent>Copy answer</TooltipContent>
              </Tooltip>
            </div>
            <div
              className="min-h-0 flex-1 overflow-auto px-3.5 pb-3.5"
              aria-label="AI-generated answer"
              data-testid="answer-box"
              role="region"
            >
              {answer?.suggestedReply ? (
                <div className="space-y-2.5">
                  {answer.sourceQuestionText ? (
                    <p
                      dir="auto"
                      className="border-l-2 border-primary/50 pl-2.5 text-xs leading-relaxed break-words whitespace-pre-wrap text-muted-foreground"
                      data-testid="answer-source-question"
                    >
                      Q: {answer.sourceQuestionText}
                    </p>
                  ) : null}
                  <p
                    dir="auto"
                    className="text-sm leading-relaxed break-words whitespace-pre-wrap text-foreground"
                  >
                    {answer.suggestedReply}
                  </p>
                </div>
              ) : answerGenerating ? (
                <div className="flex flex-col gap-2 pt-1">
                  <p className="sr-only" role="status">
                    Generating answer…
                  </p>
                  <div className="cue-shimmer w-[92%]" aria-hidden="true" />
                  <div className="cue-shimmer w-[78%]" aria-hidden="true" />
                  <div className="cue-shimmer w-[85%]" aria-hidden="true" />
                  <div className="cue-shimmer w-[46%]" aria-hidden="true" />
                </div>
              ) : (
                <div className="flex h-full flex-col items-start justify-center gap-1.5">
                  <p className="text-[13px] leading-relaxed text-muted-foreground" role="status">
                    Suggested answers appear here. A new answer replaces the previous one.
                  </p>
                </div>
              )}
            </div>
          </section>

          {transcription.errorMessage ? (
            <p
              className="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
              role="alert"
            >
              {transcription.errorMessage}
            </p>
          ) : null}
          {assistance.errorMessage ? (
            <p
              className="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
              role="alert"
            >
              {assistance.errorMessage}
            </p>
          ) : null}

          <ScreenCapturePanel
            snapshot={screenCaptureSnapshot}
            screenChangeSnapshot={screenChangeSnapshot}
            screenVisionSnapshot={screenVisionSnapshot}
            liveEnabled={liveScreenEnabled}
            liveStatusLabel={liveScreenStatusLabel}
            showDisclosure={screenVisionShowDisclosure}
            showOpenButton={false}
            onToggleLive={onToggleLiveScreen}
            onOpenPicker={onOpenScreenCapture}
            onCancelPicker={onCancelScreenCapturePicker}
            onSelectSource={onSelectScreenCaptureSource}
            onCapture={onCaptureScreen}
            onAcknowledgeVisionDisclosure={onAcknowledgeVisionDisclosure}
            onCancelVisionDisclosure={onCancelVisionDisclosure}
          />
        </div>

        {assistance.conversationMode === 'meeting' ||
        assistance.conversationMode === 'client_call' ? (
          <div className="cue-scroll-x -mx-3 flex shrink-0 items-center gap-1.5 px-3">
            {assistance.conversationMode === 'meeting' ? (
              <>
                <button
                  type="button"
                  className="cue-pill-btn"
                  onClick={onMeetingSummary}
                  disabled={!canSuggest || !onMeetingSummary}
                  aria-label="Summarize meeting discussion"
                >
                  <ScrollText aria-hidden="true" />
                  Summarize meeting
                </button>
                <button
                  type="button"
                  className="cue-pill-btn"
                  onClick={onMeetingActionItems}
                  disabled={!canSuggest || !onMeetingActionItems}
                  aria-label="Extract meeting action items"
                >
                  <ListChecks aria-hidden="true" />
                  Action items
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="cue-pill-btn"
                  onClick={onClientClarifyRequirements}
                  disabled={!canSuggest || !onClientClarifyRequirements}
                  aria-label="Clarify client requirements"
                >
                  <ClipboardList aria-hidden="true" />
                  Clarify requirements
                </button>
                <button
                  type="button"
                  className="cue-pill-btn"
                  onClick={onClientFollowUpDraft}
                  disabled={!canSuggest || !onClientFollowUpDraft}
                  aria-label="Draft client follow-up"
                >
                  <NotebookPen aria-hidden="true" />
                  Follow-up draft
                </button>
              </>
            )}
          </div>
        ) : null}

        <div className="cue-surface flex shrink-0 items-center gap-2 rounded-full p-1.5">
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                className="cue-orb"
                data-state={listening ? 'live' : 'idle'}
                onClick={listening ? onStop : onStart}
                disabled={listening ? false : !transportReady}
                aria-label={listening ? 'Stop listening' : 'Start listening'}
              >
                {listening ? (
                  <>
                    <span className="cue-orb__ring" aria-hidden="true" />
                    <span className="cue-orb__ring" aria-hidden="true" />
                    <Square aria-hidden="true" className="fill-current" />
                  </>
                ) : (
                  <Mic aria-hidden="true" />
                )}
              </button>
            </TooltipTrigger>
            <TooltipContent>
              {listening ? 'Stop listening' : transportReady ? 'Start listening' : 'Connecting…'}
            </TooltipContent>
          </Tooltip>

          <button type="button" className="cue-halo-btn" onClick={onSuggest} disabled={!canSuggest}>
            <Sparkles aria-hidden="true" />
            Suggest answer
          </button>

          {canStopLingeringStream ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  className="cue-icon-btn"
                  onClick={onStop}
                  aria-label="Stop listening"
                >
                  <Square aria-hidden="true" />
                </button>
              </TooltipTrigger>
              <TooltipContent>End stream</TooltipContent>
            </Tooltip>
          ) : null}

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                className="cue-icon-btn"
                onClick={() => {
                  void onToggleLiveScreen();
                }}
                disabled={screenCaptureSnapshot.phase === 'capturing'}
                aria-pressed={liveScreenEnabled}
                aria-label={
                  liveScreenEnabled ? 'Turn screen capture off' : 'Turn screen capture on'
                }
                data-testid="screen-capture-open"
              >
                <ScreenShare aria-hidden="true" />
              </button>
            </TooltipTrigger>
            <TooltipContent>
              {liveScreenEnabled ? 'Screen capture ON — click to turn off' : 'Screen capture OFF'}
            </TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                className="cue-icon-btn"
                onClick={onClear}
                disabled={
                  !transcriptText &&
                  !answer &&
                  !transcription.errorMessage &&
                  !assistance.errorMessage
                }
                aria-label="Clear panels"
              >
                <Eraser aria-hidden="true" />
              </button>
            </TooltipTrigger>
            <TooltipContent>Clear</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                className="cue-icon-btn"
                onClick={onNewSession}
                disabled={conversationSessionSnapshot.phase === 'resetting' || busy}
                aria-label="Start a new conversation session"
                data-testid="conversation-new-session"
              >
                <MessageSquarePlus aria-hidden="true" />
              </button>
            </TooltipTrigger>
            <TooltipContent>New session</TooltipContent>
          </Tooltip>
        </div>
      </div>
    </TooltipProvider>
  );
}
