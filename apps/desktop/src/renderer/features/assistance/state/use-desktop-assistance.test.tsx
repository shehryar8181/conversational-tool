import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { RealtimeClientSnapshot } from '@project/realtime/browser';

import type { DesktopAPI } from '../../../../shared/types/desktop-api.js';
import { INITIAL_TRANSCRIPTION_SNAPSHOT } from '../../../../shared/types/transcription-types.js';
import { useDesktopAssistance } from './use-desktop-assistance.js';

const connectedRealtime: RealtimeClientSnapshot = {
  phase: 'connected',
  connectionId: '11111111-1111-4111-8111-111111111111',
  protocolVersion: 1,
  errorCode: null,
  errorMessage: null,
  lastReadyAt: new Date().toISOString(),
};

function createApi(configure = vi.fn(async () => ({ ok: true as const }))) {
  const listeners = new Set<(message: unknown) => void>();
  const api = {
    assistance: {
      configure,
      request: vi.fn(async () => ({ ok: true as const })),
      copyText: vi.fn(async () => ({ ok: true as const })),
      onProtocolMessage: (listener: (message: unknown) => void) => {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      },
    },
  } as unknown as DesktopAPI;
  return { api, configure, listeners };
}

describe('useDesktopAssistance', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it('defaults automatic answers on without disclosure and stays idle without a stream', () => {
    localStorage.clear();
    const { api, configure } = createApi();
    const { result } = renderHook(() =>
      useDesktopAssistance({
        api,
        authenticated: true,
        realtimeSnapshot: connectedRealtime,
        transcriptionSnapshot: INITIAL_TRANSCRIPTION_SNAPSHOT,
      }),
    );
    expect(result.current.snapshot.automaticEnabled).toBe(true);
    expect(result.current.snapshot.disclosureAcknowledged).toBe(false);
    expect(result.current.snapshot.phase).toBe('idle');
    expect(result.current.snapshot.errorMessage).toBeNull();
    expect(configure).not.toHaveBeenCalled();
  });

  it('does not configure assistance while the stream is only starting', async () => {
    const { api, configure } = createApi();
    const { result, rerender } = renderHook(
      (props: { streamId: string | null; streamPhase: 'idle' | 'starting' | 'ready' }) =>
        useDesktopAssistance({
          api,
          authenticated: true,
          realtimeSnapshot: connectedRealtime,
          transcriptionSnapshot: {
            ...INITIAL_TRANSCRIPTION_SNAPSHOT,
            streamId: props.streamId,
            streamPhase: props.streamPhase,
          },
        }),
      {
        initialProps: {
          streamId: null as string | null,
          streamPhase: 'idle' as 'idle' | 'starting' | 'ready',
        },
      },
    );

    await act(async () => {
      await result.current.acknowledgeDisclosureAndEnable();
    });
    expect(configure).not.toHaveBeenCalled();

    rerender({
      streamId: '22222222-2222-4222-8222-222222222222',
      streamPhase: 'starting',
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(configure).not.toHaveBeenCalled();

    rerender({
      streamId: '22222222-2222-4222-8222-222222222222',
      streamPhase: 'ready',
    });

    await waitFor(() => {
      expect(configure).toHaveBeenCalled();
    });
    expect(configure).toHaveBeenCalledWith(
      expect.objectContaining({
        streamId: '22222222-2222-4222-8222-222222222222',
        automaticEnabled: true,
        disclosureAcknowledged: true,
      }),
    );
  });

  it('ignores unsolicited ASSISTANCE_STREAM_NOT_FOUND errors', async () => {
    const { api, listeners } = createApi();
    const { result } = renderHook(() =>
      useDesktopAssistance({
        api,
        authenticated: true,
        realtimeSnapshot: connectedRealtime,
        transcriptionSnapshot: INITIAL_TRANSCRIPTION_SNAPSHOT,
      }),
    );

    act(() => {
      for (const listener of listeners) {
        listener({
          type: 'assistance.error',
          payload: {
            code: 'ASSISTANCE_STREAM_NOT_FOUND',
            message: 'No active transcription stream is available for assistance.',
            streamId: null,
            requestId: null,
          },
        });
      }
    });

    expect(result.current.snapshot.phase).toBe('idle');
    expect(result.current.snapshot.errorMessage).toBeNull();
  });

  it('shows an actionable message when Suggest is clicked without a ready stream', async () => {
    const { api } = createApi();
    const { result } = renderHook(() =>
      useDesktopAssistance({
        api,
        authenticated: true,
        realtimeSnapshot: connectedRealtime,
        transcriptionSnapshot: INITIAL_TRANSCRIPTION_SNAPSHOT,
      }),
    );

    await act(async () => {
      await result.current.suggestResponse();
    });

    expect(result.current.snapshot.phase).toBe('error');
    expect(result.current.snapshot.errorMessage).toMatch(/start listening/i);
  });

  it('renders automatic suggestions delivered from the server', async () => {
    const { api, listeners } = createApi();
    const { result } = renderHook(() =>
      useDesktopAssistance({
        api,
        authenticated: true,
        realtimeSnapshot: connectedRealtime,
        transcriptionSnapshot: {
          ...INITIAL_TRANSCRIPTION_SNAPSHOT,
          streamId: '22222222-2222-4222-8222-222222222222',
          streamPhase: 'ready',
          segments: [
            {
              segmentId: 'seg-1',
              text: 'What is JavaScript?',
              revision: 1,
              isFinal: true,
            },
          ],
        },
      }),
    );

    const requestId = '33333333-3333-4333-8333-333333333333';
    act(() => {
      for (const listener of listeners) {
        listener({
          type: 'assistance.status',
          payload: {
            streamId: '22222222-2222-4222-8222-222222222222',
            requestId,
            phase: 'evaluating',
          },
        });
        listener({
          type: 'assistance.suggestion',
          payload: {
            streamId: '22222222-2222-4222-8222-222222222222',
            requestId,
            suggestionId: '44444444-4444-4444-8444-444444444444',
            sourceSegmentIds: ['seg-1'],
            suggestedReply: 'JavaScript is a programming language.',
            responseLanguage: 'en',
            triggerType: 'question',
            requiresPersonalization: false,
            automatic: true,
            questionId: '55555555-5555-4555-8555-555555555555',
            sourceQuestionText: 'What is JavaScript?',
          },
        });
      }
    });

    await waitFor(() => {
      expect(result.current.snapshot.suggestion?.suggestedReply).toContain('JavaScript');
    });
    expect(result.current.snapshot.suggestion?.automatic).toBe(true);
    expect(result.current.snapshot.phase).toBe('completed');
    expect(result.current.snapshot.answerHistory).toHaveLength(1);
    expect(result.current.snapshot.answerHistory[0]?.suggestedReply).toContain('JavaScript');
  });

  it('respects a saved preference to keep automatic answers off', () => {
    localStorage.setItem(
      'desktop.assistance.preferences.v1',
      JSON.stringify({ automaticEnabled: false, disclosureAcknowledged: true }),
    );
    const { api } = createApi();
    const { result } = renderHook(() =>
      useDesktopAssistance({
        api,
        authenticated: true,
        realtimeSnapshot: connectedRealtime,
        transcriptionSnapshot: INITIAL_TRANSCRIPTION_SNAPSHOT,
      }),
    );
    expect(result.current.snapshot.automaticEnabled).toBe(false);
    expect(result.current.snapshot.disclosureAcknowledged).toBe(true);
  });
});
