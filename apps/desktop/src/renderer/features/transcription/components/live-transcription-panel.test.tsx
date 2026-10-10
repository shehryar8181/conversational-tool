import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { INITIAL_TRANSCRIPTION_SNAPSHOT } from '../../../../shared/types/transcription-types.js';
import { LiveTranscriptionPanel } from './live-transcription-panel.js';

const realtimeConnected = {
  phase: 'connected' as const,
  connectionId: '550e8400-e29b-41d4-a716-446655440001',
  protocolVersion: 1,
  errorCode: null,
  errorMessage: null,
  lastReadyAt: new Date().toISOString(),
};

describe('LiveTranscriptionPanel', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders idle controls and empty transcript', () => {
    render(
      <LiveTranscriptionPanel
        realtimeSnapshot={realtimeConnected}
        transcription={INITIAL_TRANSCRIPTION_SNAPSHOT}
        statusLabel="Idle"
        onStart={vi.fn()}
        onStop={vi.fn()}
        onClear={vi.fn()}
      />,
    );

    expect(screen.getByRole('button', { name: /start listening/i })).toBeEnabled();
    expect(screen.getByLabelText(/live transcript/i)).toHaveTextContent(/appear here/i);
    expect(screen.getByText(/microphone idle/i)).toBeInTheDocument();
  });

  it('keeps Start listening enabled while stream is idle even if transport is connected', () => {
    render(
      <LiveTranscriptionPanel
        realtimeSnapshot={realtimeConnected}
        transcription={{
          ...INITIAL_TRANSCRIPTION_SNAPSHOT,
          streamPhase: 'idle',
          streamId: null,
        }}
        statusLabel="Idle"
        onStart={vi.fn()}
        onStop={vi.fn()}
        onClear={vi.fn()}
      />,
    );

    expect(screen.getByRole('button', { name: /start listening/i })).toBeEnabled();
    expect(screen.getByRole('button', { name: /start listening/i })).not.toBeDisabled();
  });

  it('shows recording state and final transcript segments', async () => {
    const events = userEvent.setup();
    const onStop = vi.fn();
    const onClear = vi.fn();

    render(
      <LiveTranscriptionPanel
        realtimeSnapshot={realtimeConnected}
        transcription={{
          ...INITIAL_TRANSCRIPTION_SNAPSHOT,
          recording: true,
          capturePhase: 'recording',
          streamPhase: 'ready',
          streamId: '550e8400-e29b-41d4-a716-446655440099',
          segments: [
            {
              segmentId: 'seg-1',
              text: 'hello world',
              revision: 2,
              isFinal: true,
              language: 'en',
            },
          ],
          partialText: 'partial…',
        }}
        statusLabel="Recording"
        onStart={vi.fn()}
        onStop={onStop}
        onClear={onClear}
      />,
    );

    expect(screen.getByText(/microphone active/i)).toBeInTheDocument();
    expect(screen.getByText('hello world')).toBeInTheDocument();
    expect(screen.getByLabelText(/partial transcript/i)).toHaveTextContent('partial…');

    await events.click(screen.getByRole('button', { name: /stop listening/i }));
    expect(onStop).toHaveBeenCalledTimes(1);
    await events.click(screen.getByRole('button', { name: /clear transcript/i }));
    expect(onClear).toHaveBeenCalledTimes(1);
  });
});
