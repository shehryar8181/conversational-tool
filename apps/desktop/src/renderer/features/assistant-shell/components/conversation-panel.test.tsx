import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { INITIAL_ASSISTANCE_SNAPSHOT } from '../../../../shared/types/assistance-types.js';
import { INITIAL_SCREEN_CAPTURE_SNAPSHOT } from '../../../../shared/types/screen-capture-types.js';
import { INITIAL_SCREEN_CHANGE_SNAPSHOT } from '../../../../shared/types/screen-change-types.js';
import { INITIAL_LANGUAGE_BARRIER_SNAPSHOT } from '../../../../shared/types/language-barrier-types.js';
import { INITIAL_SCREEN_VISION_SNAPSHOT } from '../../../../shared/types/screen-vision-types.js';
import { INITIAL_TRANSCRIPTION_SNAPSHOT } from '../../../../shared/types/transcription-types.js';
import { createActiveSession } from '../../conversation-session/lib/conversation-session.js';
import { ConversationPanel } from './conversation-panel.js';

const connectedRealtime = {
  phase: 'connected' as const,
  connectionId: '11111111-1111-4111-8111-111111111111',
  protocolVersion: 1,
  errorCode: null,
  errorMessage: null,
  lastReadyAt: new Date().toISOString(),
};

const screenCaptureProps = {
  screenCaptureSnapshot: INITIAL_SCREEN_CAPTURE_SNAPSHOT,
  screenChangeSnapshot: INITIAL_SCREEN_CHANGE_SNAPSHOT,
  screenChangeCanStart: false,
  screenVisionSnapshot: INITIAL_SCREEN_VISION_SNAPSHOT,
  screenVisionCanUnderstand: false,
  screenVisionCanScreenCode: false,
  screenVisionCanScreenDebug: false,
  screenVisionShowDisclosure: false,
  screenVisionCodingInstruction: '',
  screenVisionDebuggingInstruction: '',
  liveScreenEnabled: false,
  liveScreenStatusLabel: 'Off',
  conversationSessionSnapshot: createActiveSession({
    conversationSessionId: '11111111-1111-4111-8111-111111111111',
    sessionGeneration: 1,
    startedAtMs: 1,
  }),
  conversationSessionStatusLabel: 'Session active',
  onNewSession: vi.fn(),
  onScreenCoding: vi.fn(),
  onScreenDebugging: vi.fn(),
  onScreenCodingInstructionChange: vi.fn(),
  onScreenDebuggingInstructionChange: vi.fn(),
  onOpenScreenCapture: vi.fn(),
  onToggleLiveScreen: vi.fn(),
  onCancelScreenCapturePicker: vi.fn(),
  onSelectScreenCaptureSource: vi.fn(),
  onCaptureScreen: vi.fn(),
  onRecaptureScreen: vi.fn(),
  onClearScreenCapture: vi.fn(),
  onStartScreenChangeMonitoring: vi.fn(),
  onStopScreenChangeMonitoring: vi.fn(),
  onUnderstandScreen: vi.fn(),
  onAcknowledgeVisionDisclosure: vi.fn(),
  onCancelVisionDisclosure: vi.fn(),
  languageBarrierSnapshot: INITIAL_LANGUAGE_BARRIER_SNAPSHOT,
  onLanguageBarrierPause: vi.fn(),
  onLanguageBarrierResume: vi.fn(),
  onLanguageBarrierStop: vi.fn(),
  onLanguageBarrierSourceChange: vi.fn(),
  onLanguageBarrierComprehensionChange: vi.fn(),
  onLanguageBarrierReplyChange: vi.fn(),
  onLanguageBarrierTranslateLatest: vi.fn(),
  onLanguageBarrierRetry: vi.fn(),
  onLanguageBarrierSuggestReply: vi.fn(),
  onLanguageBarrierClearSuggestedReply: vi.fn(),
  onLanguageBarrierCopyText: vi.fn(),
};

describe('ConversationPanel', () => {
  afterEach(() => {
    cleanup();
  });

  it('shows two panels without configuration controls or chat timeline', () => {
    render(
      <ConversationPanel
        realtimeSnapshot={connectedRealtime}
        transcription={INITIAL_TRANSCRIPTION_SNAPSHOT}
        assistance={INITIAL_ASSISTANCE_SNAPSHOT}
        transcriptionStatusLabel="Idle"
        assistanceStatusLabel="Idle"
        audioSourceLabel="Default microphone"
        busy={false}
        onStart={vi.fn()}
        onStop={vi.fn()}
        onClear={vi.fn()}
        onSuggest={vi.fn()}
        onCopy={vi.fn()}
        {...screenCaptureProps}
      />,
    );

    expect(screen.getByLabelText(/^transcription$/i)).toBeInTheDocument();
    expect(screen.getByTestId('screen-capture-open')).toBeInTheDocument();
    expect(screen.getByLabelText(/^ai answer$/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /start listening/i })).toBeInTheDocument();
    expect(screen.queryByLabelText(/automatic answers/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/conversation mode/i)).not.toBeInTheDocument();
    expect(screen.queryByTestId('chat-incoming-turn')).not.toBeInTheDocument();
  });

  it('keeps earlier clauses of a long question while a live partial continues', () => {
    render(
      <ConversationPanel
        realtimeSnapshot={connectedRealtime}
        transcription={{
          ...INITIAL_TRANSCRIPTION_SNAPSHOT,
          streamPhase: 'ready',
          streamId: '22222222-2222-4222-8222-222222222222',
          recording: true,
          segments: [
            {
              segmentId: 'seg-1',
              text: 'How would you design distributed locking with Redis',
              revision: 1,
              isFinal: true,
            },
            {
              segmentId: 'seg-2',
              text: 'for payment retries and idempotency keys,',
              revision: 1,
              isFinal: true,
            },
          ],
          partialText: 'and what happens if one payment times out?',
        }}
        assistance={INITIAL_ASSISTANCE_SNAPSHOT}
        transcriptionStatusLabel="Listening"
        assistanceStatusLabel="Idle"
        audioSourceLabel="Microphone"
        busy={false}
        onStart={vi.fn()}
        onStop={vi.fn()}
        onClear={vi.fn()}
        onSuggest={vi.fn()}
        onCopy={vi.fn()}
        {...screenCaptureProps}
      />,
    );

    const box = screen.getByTestId('transcription-box');
    expect(box).toHaveTextContent('How would you design distributed locking with Redis');
    expect(box).toHaveTextContent('for payment retries and idempotency keys');
    expect(box).toHaveTextContent('and what happens if one payment times out?');
    expect(screen.getAllByTestId('transcription-box')).toHaveLength(1);
  });

  it('preserves the full finalized multi-segment question in the transcription box', () => {
    render(
      <ConversationPanel
        realtimeSnapshot={connectedRealtime}
        transcription={{
          ...INITIAL_TRANSCRIPTION_SNAPSHOT,
          streamPhase: 'ready',
          streamId: '22222222-2222-4222-8222-222222222222',
          recording: true,
          segments: [
            {
              segmentId: 'seg-1',
              text: 'How would you design distributed locking with Redis',
              revision: 1,
              isFinal: true,
            },
            {
              segmentId: 'seg-2',
              text: 'for payment retries, including idempotency keys,',
              revision: 1,
              isFinal: true,
            },
            {
              segmentId: 'seg-3',
              text: 'and what happens if one payment times out?',
              revision: 1,
              isFinal: true,
            },
          ],
          partialText: null,
        }}
        assistance={INITIAL_ASSISTANCE_SNAPSHOT}
        transcriptionStatusLabel="Listening"
        assistanceStatusLabel="Idle"
        audioSourceLabel="Microphone"
        busy={false}
        onStart={vi.fn()}
        onStop={vi.fn()}
        onClear={vi.fn()}
        onSuggest={vi.fn()}
        onCopy={vi.fn()}
        {...screenCaptureProps}
      />,
    );

    const box = screen.getByTestId('transcription-box');
    expect(box).toHaveTextContent('How would you design distributed locking');
    expect(box).toHaveTextContent('idempotency keys');
    expect(box).toHaveTextContent('one payment times out');
  });

  it('keeps a single answer box and replaces the previous answer', () => {
    const { rerender } = render(
      <ConversationPanel
        realtimeSnapshot={connectedRealtime}
        transcription={{
          ...INITIAL_TRANSCRIPTION_SNAPSHOT,
          segments: [
            {
              segmentId: 'seg-1',
              text: 'What is TypeScript?',
              revision: 1,
              isFinal: true,
            },
          ],
        }}
        assistance={{
          ...INITIAL_ASSISTANCE_SNAPSHOT,
          phase: 'completed',
          suggestion: {
            suggestionId: 'ans-1',
            requestId: 'req-1',
            suggestedReply: 'TypeScript adds types to JavaScript.',
            triggerType: 'question',
            requiresPersonalization: false,
            automatic: true,
            sourceSegmentIds: ['seg-1'],
            sourceQuestionText: 'What is TypeScript?',
          },
        }}
        transcriptionStatusLabel="Idle"
        assistanceStatusLabel="Suggestion ready"
        audioSourceLabel="System audio"
        busy={false}
        onStart={vi.fn()}
        onStop={vi.fn()}
        onClear={vi.fn()}
        onSuggest={vi.fn()}
        onCopy={vi.fn()}
        {...screenCaptureProps}
      />,
    );

    expect(screen.getByTestId('answer-box')).toHaveTextContent('TypeScript adds types');
    expect(screen.getByTestId('answer-source-question')).toHaveTextContent('What is TypeScript?');
    expect(screen.getAllByTestId('answer-box')).toHaveLength(1);

    rerender(
      <ConversationPanel
        realtimeSnapshot={connectedRealtime}
        transcription={{
          ...INITIAL_TRANSCRIPTION_SNAPSHOT,
          segments: [
            {
              segmentId: 'seg-1',
              text: 'What is TypeScript?',
              revision: 1,
              isFinal: true,
            },
            {
              segmentId: 'seg-2',
              text: 'What is React?',
              revision: 1,
              isFinal: true,
            },
          ],
        }}
        assistance={{
          ...INITIAL_ASSISTANCE_SNAPSHOT,
          phase: 'completed',
          suggestion: {
            suggestionId: 'ans-2',
            requestId: 'req-2',
            suggestedReply: 'React is a UI library.',
            triggerType: 'question',
            requiresPersonalization: false,
            automatic: true,
            sourceSegmentIds: ['seg-2'],
            sourceQuestionText: 'What is React?',
          },
        }}
        transcriptionStatusLabel="Idle"
        assistanceStatusLabel="Suggestion ready"
        audioSourceLabel="System audio"
        busy={false}
        onStart={vi.fn()}
        onStop={vi.fn()}
        onClear={vi.fn()}
        onSuggest={vi.fn()}
        onCopy={vi.fn()}
        {...screenCaptureProps}
      />,
    );

    expect(screen.getByTestId('answer-box')).toHaveTextContent('React is a UI library');
    expect(screen.getByTestId('answer-box')).not.toHaveTextContent('TypeScript adds types');
    expect(screen.getAllByTestId('answer-box')).toHaveLength(1);
  });

  it('does not keep the previous answer beside a new question', () => {
    const { rerender } = render(
      <ConversationPanel
        realtimeSnapshot={connectedRealtime}
        transcription={{
          ...INITIAL_TRANSCRIPTION_SNAPSHOT,
          segments: [
            {
              segmentId: 'seg-1',
              text: 'How do you identify a memory leak in production, protect users from downtime, and deploy a fix?',
              revision: 1,
              isFinal: true,
            },
          ],
        }}
        assistance={{
          ...INITIAL_ASSISTANCE_SNAPSHOT,
          phase: 'completed',
          suggestion: {
            suggestionId: 'ans-1',
            requestId: 'req-1',
            suggestedReply:
              'Identify the memory leak, protect users from downtime, and deploy a fix.',
            triggerType: 'question',
            requiresPersonalization: false,
            automatic: true,
            sourceSegmentIds: ['seg-1'],
            sourceQuestionText:
              'How do you identify a memory leak in production, protect users from downtime, and deploy a fix?',
          },
        }}
        transcriptionStatusLabel="Idle"
        assistanceStatusLabel="Suggestion ready"
        audioSourceLabel="Microphone"
        busy={false}
        onStart={vi.fn()}
        onStop={vi.fn()}
        onClear={vi.fn()}
        onSuggest={vi.fn()}
        onCopy={vi.fn()}
        {...screenCaptureProps}
      />,
    );

    expect(screen.getByTestId('answer-box')).toHaveTextContent('memory leak');

    rerender(
      <ConversationPanel
        realtimeSnapshot={connectedRealtime}
        transcription={{
          ...INITIAL_TRANSCRIPTION_SNAPSHOT,
          segments: [
            {
              segmentId: 'seg-1',
              text: 'How do you identify a memory leak in production, protect users from downtime, and deploy a fix?',
              revision: 1,
              isFinal: true,
            },
            {
              segmentId: 'seg-2',
              text: 'How would you design a distributed payment processing system that handles provider timeouts, prevents duplicate charges, and keeps order and payment statuses consistent when webhooks arrive late or out of order?',
              revision: 1,
              isFinal: true,
            },
          ],
        }}
        assistance={{
          ...INITIAL_ASSISTANCE_SNAPSHOT,
          phase: 'completed',
          suggestion: {
            suggestionId: 'ans-1',
            requestId: 'req-1',
            suggestedReply:
              'Identify the memory leak, protect users from downtime, and deploy a fix.',
            triggerType: 'question',
            requiresPersonalization: false,
            automatic: true,
            sourceSegmentIds: ['seg-1'],
            sourceQuestionText:
              'How do you identify a memory leak in production, protect users from downtime, and deploy a fix?',
          },
        }}
        transcriptionStatusLabel="Idle"
        assistanceStatusLabel="Suggestion ready"
        audioSourceLabel="Microphone"
        busy={false}
        onStart={vi.fn()}
        onStop={vi.fn()}
        onClear={vi.fn()}
        onSuggest={vi.fn()}
        onCopy={vi.fn()}
        {...screenCaptureProps}
      />,
    );

    expect(screen.getByTestId('transcription-box')).toHaveTextContent('payment processing');
    expect(screen.getByTestId('transcription-box')).not.toHaveTextContent('memory leak');
    expect(screen.getByTestId('answer-box')).not.toHaveTextContent('memory leak');
    expect(screen.getByTestId('answer-box')).not.toHaveTextContent('downtime');
  });

  it('shows session status and invokes onNewSession without implying transport ended', () => {
    const onNewSession = vi.fn();
    render(
      <ConversationPanel
        realtimeSnapshot={connectedRealtime}
        transcription={INITIAL_TRANSCRIPTION_SNAPSHOT}
        assistance={INITIAL_ASSISTANCE_SNAPSHOT}
        transcriptionStatusLabel="Idle"
        assistanceStatusLabel="Idle"
        audioSourceLabel="Default microphone"
        busy={false}
        onStart={vi.fn()}
        onStop={vi.fn()}
        onClear={vi.fn()}
        onSuggest={vi.fn()}
        onCopy={vi.fn()}
        {...screenCaptureProps}
        onNewSession={onNewSession}
      />,
    );

    expect(screen.getByText('Session active')).toBeInTheDocument();
    expect(screen.getByTestId('conversation-new-session')).toBeEnabled();
    fireEvent.click(screen.getByTestId('conversation-new-session'));
    expect(onNewSession).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/connected/i)).toBeInTheDocument();
  });
});
