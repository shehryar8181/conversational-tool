import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { INITIAL_ASSISTANCE_SNAPSHOT } from '../../../../shared/types/assistance-types.js';
import { INITIAL_TRANSCRIPTION_SNAPSHOT } from '../../../../shared/types/transcription-types.js';
import { LiveAssistancePanel } from './live-assistance-panel.js';

describe('LiveAssistancePanel', () => {
  afterEach(() => {
    cleanup();
  });

  it('defaults automatic suggestions off and shows empty guidance', () => {
    render(
      <LiveAssistancePanel
        assistance={INITIAL_ASSISTANCE_SNAPSHOT}
        transcription={INITIAL_TRANSCRIPTION_SNAPSHOT}
        statusLabel="Idle"
        showDisclosure={false}
        busy={false}
        onToggleAutomatic={vi.fn()}
        onAcknowledgeDisclosure={vi.fn()}
        onCancelDisclosure={vi.fn()}
        onModeChange={vi.fn()}
        onStyleChange={vi.fn()}
        onLanguageChange={vi.fn()}
        onSuggest={vi.fn()}
        onCopy={vi.fn()}
        onDismiss={vi.fn()}
      />,
    );

    expect(screen.getByLabelText(/automatic suggestions/i)).not.toBeChecked();
    expect(screen.getByText(/capture a finalized transcript/i)).toBeInTheDocument();
    expect(screen.queryByText(/assistance issue/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/no active transcription stream/i)).not.toBeInTheDocument();
  });

  it('keeps Start Listening unrelated controls usable when an assistance error is shown', () => {
    render(
      <LiveAssistancePanel
        assistance={{
          ...INITIAL_ASSISTANCE_SNAPSHOT,
          phase: 'error',
          errorCode: 'ASSISTANCE_STREAM_NOT_FOUND',
          errorMessage:
            'Start listening and let the app capture a question before requesting an answer.',
        }}
        transcription={INITIAL_TRANSCRIPTION_SNAPSHOT}
        statusLabel="Assistance error"
        showDisclosure={false}
        busy={false}
        onToggleAutomatic={vi.fn()}
        onAcknowledgeDisclosure={vi.fn()}
        onCancelDisclosure={vi.fn()}
        onModeChange={vi.fn()}
        onStyleChange={vi.fn()}
        onLanguageChange={vi.fn()}
        onSuggest={vi.fn()}
        onCopy={vi.fn()}
        onDismiss={vi.fn()}
      />,
    );

    expect(screen.getByText(/assistance issue/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /suggest answer/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /^clear$/i })).toBeEnabled();
  });

  it('shows an automatic answer without requiring Suggest answer', () => {
    render(
      <LiveAssistancePanel
        assistance={{
          ...INITIAL_ASSISTANCE_SNAPSHOT,
          automaticEnabled: true,
          disclosureAcknowledged: true,
          phase: 'completed',
          suggestion: {
            suggestionId: '33333333-3333-4333-8333-333333333333',
            requestId: '22222222-2222-4222-8222-222222222222',
            suggestedReply: 'JavaScript is a programming language for the web.',
            responseLanguage: 'en',
            triggerType: 'question',
            requiresPersonalization: false,
            automatic: true,
            sourceSegmentIds: ['seg-1'],
            questionId: '44444444-4444-4444-8444-444444444444',
            sourceQuestionText: 'What is JavaScript?',
          },
        }}
        transcription={{
          ...INITIAL_TRANSCRIPTION_SNAPSHOT,
          streamId: '11111111-1111-4111-8111-111111111111',
          streamPhase: 'ready',
          segments: [
            {
              segmentId: 'seg-1',
              text: 'What is JavaScript?',
              revision: 1,
              isFinal: true,
            },
          ],
        }}
        statusLabel="Suggestion ready"
        showDisclosure={false}
        busy={false}
        onToggleAutomatic={vi.fn()}
        onAcknowledgeDisclosure={vi.fn()}
        onCancelDisclosure={vi.fn()}
        onModeChange={vi.fn()}
        onStyleChange={vi.fn()}
        onLanguageChange={vi.fn()}
        onSuggest={vi.fn()}
        onCopy={vi.fn()}
        onDismiss={vi.fn()}
      />,
    );

    expect(screen.getByLabelText(/automatic suggestions/i)).toBeChecked();
    expect(screen.getByText(/javascript is a programming language/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /suggest answer/i })).toBeEnabled();
  });

  it('renders a validated suggestion and supports copy/dismiss', async () => {
    const onCopy = vi.fn();
    const onDismiss = vi.fn();
    const events = userEvent.setup();

    render(
      <LiveAssistancePanel
        assistance={{
          ...INITIAL_ASSISTANCE_SNAPSHOT,
          phase: 'completed',
          suggestion: {
            suggestionId: '33333333-3333-4333-8333-333333333333',
            requestId: '22222222-2222-4222-8222-222222222222',
            suggestedReply: 'I can take that next week.',
            responseLanguage: 'en',
            triggerType: 'request',
            requiresPersonalization: false,
            automatic: false,
            sourceSegmentIds: ['seg-1'],
            questionId: '44444444-4444-4444-8444-444444444444',
            sourceQuestionText: 'Can you take this?',
          },
        }}
        transcription={{
          ...INITIAL_TRANSCRIPTION_SNAPSHOT,
          streamId: '11111111-1111-4111-8111-111111111111',
          segments: [
            {
              segmentId: 'seg-1',
              text: 'Can you take this?',
              revision: 1,
              isFinal: true,
            },
          ],
        }}
        statusLabel="Suggestion ready"
        showDisclosure={false}
        busy={false}
        onToggleAutomatic={vi.fn()}
        onAcknowledgeDisclosure={vi.fn()}
        onCancelDisclosure={vi.fn()}
        onModeChange={vi.fn()}
        onStyleChange={vi.fn()}
        onLanguageChange={vi.fn()}
        onSuggest={vi.fn()}
        onCopy={onCopy}
        onDismiss={onDismiss}
      />,
    );

    expect(screen.getByText(/i can take that next week/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/source question/i)).toHaveTextContent(/can you take this/i);
    expect(screen.getByLabelText(/ai-generated answer/i)).toBeInTheDocument();
    await events.click(screen.getByRole('button', { name: /^copy$/i }));
    await events.click(screen.getByRole('button', { name: /^clear$/i }));
    expect(onCopy).toHaveBeenCalledOnce();
    expect(onDismiss).toHaveBeenCalledOnce();
  });
});
