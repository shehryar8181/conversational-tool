import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { INITIAL_ASSISTANCE_SNAPSHOT } from '../../../../shared/types/assistance-types.js';
import { INITIAL_TRANSCRIPTION_SNAPSHOT } from '../../../../shared/types/transcription-types.js';
import { ConversationPanel } from './conversation-panel.js';

const connectedRealtime = {
  phase: 'connected' as const,
  connectionId: '11111111-1111-4111-8111-111111111111',
  protocolVersion: 1,
  errorCode: null,
  errorMessage: null,
  lastReadyAt: new Date().toISOString(),
};

describe('ConversationPanel', () => {
  afterEach(() => {
    cleanup();
  });

  it('is chat-first without configuration controls', () => {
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
      />,
    );

    expect(screen.getByLabelText(/^conversation$/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /start listening/i })).toBeInTheDocument();
    expect(screen.queryByLabelText(/automatic answers/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/conversation mode/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/audio source type/i)).not.toBeInTheDocument();
    expect(screen.getByText(/does not identify individual speakers/i)).toBeInTheDocument();
  });

  it('replaces the provisional preview and keeps finalized turns', () => {
    const { rerender } = render(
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
              text: 'What is JavaScript?',
              revision: 1,
              isFinal: true,
            },
          ],
          partialText: 'Could you also',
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
      />,
    );

    expect(screen.getByTestId('chat-incoming-turn')).toHaveTextContent('What is JavaScript?');
    expect(screen.getByTestId('chat-partial-preview')).toHaveTextContent('Could you also');
    expect(screen.getAllByTestId('chat-partial-preview')).toHaveLength(1);

    rerender(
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
              text: 'What is JavaScript?',
              revision: 1,
              isFinal: true,
            },
          ],
          partialText: 'Could you also explain closures?',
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
      />,
    );

    expect(screen.getByTestId('chat-incoming-turn')).toHaveTextContent('What is JavaScript?');
    expect(screen.getByTestId('chat-partial-preview')).toHaveTextContent(
      'Could you also explain closures?',
    );
    expect(screen.getAllByTestId('chat-partial-preview')).toHaveLength(1);
    expect(screen.queryByText(/interviewer/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/^you$/i)).not.toBeInTheDocument();
  });

  it('renders AI answers distinctly from captured audio', () => {
    render(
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
          answerHistory: [
            {
              suggestionId: 'ans-1',
              requestId: 'req-1',
              suggestedReply: 'TypeScript adds types to JavaScript.',
              triggerType: 'question',
              requiresPersonalization: false,
              automatic: true,
              sourceSegmentIds: ['seg-1'],
            },
          ],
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
      />,
    );

    expect(screen.getByTestId('chat-incoming-turn')).toHaveTextContent('What is TypeScript?');
    expect(screen.getByTestId('chat-answer')).toHaveTextContent('TypeScript adds types');
    expect(screen.getByText(/source: system audio/i)).toBeInTheDocument();
  });
});
