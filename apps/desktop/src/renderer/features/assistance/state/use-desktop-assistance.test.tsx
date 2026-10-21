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

  it('ignores stale suggestion traffic after a newer request is pending or completed', async () => {
    const { api, listeners } = createApi();
    const streamId = '22222222-2222-4222-8222-222222222222';
    const { result } = renderHook(() =>
      useDesktopAssistance({
        api,
        authenticated: true,
        realtimeSnapshot: connectedRealtime,
        transcriptionSnapshot: {
          ...INITIAL_TRANSCRIPTION_SNAPSHOT,
          streamId,
          streamPhase: 'ready',
        },
      }),
    );

    const older = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const newer = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

    act(() => {
      for (const listener of listeners) {
        listener({
          type: 'assistance.status',
          payload: { streamId, requestId: newer, phase: 'generating' },
        });
      }
    });
    expect(result.current.snapshot.pendingRequestId).toBe(newer);

    act(() => {
      for (const listener of listeners) {
        listener({
          type: 'assistance.suggestion_delta',
          payload: { streamId, requestId: older, delta: 'STALE-' },
        });
      }
    });
    // Stale delta must not paint — including in the same turn as status.
    expect(result.current.snapshot.suggestion?.suggestedReply ?? '').not.toContain('STALE');
    expect(result.current.snapshot.pendingRequestId).toBe(newer);

    act(() => {
      for (const listener of listeners) {
        listener({
          type: 'assistance.suggestion',
          payload: {
            streamId,
            requestId: newer,
            suggestionId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
            sourceSegmentIds: ['seg-new'],
            suggestedReply: 'Current answer for the newer question.',
            responseLanguage: 'en',
            triggerType: 'question',
            requiresPersonalization: false,
            automatic: true,
            questionId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
            sourceQuestionText: 'What is newer?',
          },
        });
      }
    });

    await waitFor(() => {
      expect(result.current.snapshot.suggestion?.suggestedReply).toContain('newer question');
    });
    expect(result.current.snapshot.suggestion?.suggestedReply).not.toContain('STALE');

    act(() => {
      for (const listener of listeners) {
        listener({
          type: 'assistance.suggestion',
          payload: {
            streamId,
            requestId: older,
            suggestionId: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
            sourceSegmentIds: ['seg-old'],
            suggestedReply: 'Late stale answer that must not replace the current one.',
            responseLanguage: 'en',
            triggerType: 'question',
            requiresPersonalization: false,
            automatic: true,
            questionId: 'ffffffff-ffff-4fff-8fff-ffffffffffff',
            sourceQuestionText: 'What is older?',
          },
        });
      }
    });

    expect(result.current.snapshot.suggestion?.requestId).toBe(newer);
    expect(result.current.snapshot.suggestion?.suggestedReply).toContain('newer question');
    expect(result.current.snapshot.suggestion?.suggestedReply).not.toMatch(/stale/i);
  });

  it('binds consecutive completed answers to their own questions (no stale reuse)', async () => {
    const { api, listeners } = createApi();
    const streamId = '22222222-2222-4222-8222-222222222222';
    const { result } = renderHook(() =>
      useDesktopAssistance({
        api,
        authenticated: true,
        realtimeSnapshot: connectedRealtime,
        transcriptionSnapshot: {
          ...INITIAL_TRANSCRIPTION_SNAPSHOT,
          streamId,
          streamPhase: 'ready',
        },
      }),
    );

    const first = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const second = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

    act(() => {
      for (const listener of listeners) {
        listener({
          type: 'assistance.status',
          payload: { streamId, requestId: first, phase: 'generating' },
        });
        listener({
          type: 'assistance.suggestion',
          payload: {
            streamId,
            requestId: first,
            suggestionId: '11111111-1111-4111-8111-111111111111',
            sourceSegmentIds: ['seg-chat'],
            suggestedReply: 'Design a real-time chat with websockets, presence, and fan-out.',
            responseLanguage: 'en',
            triggerType: 'question',
            requiresPersonalization: false,
            automatic: true,
            questionId: '22111111-1111-4111-8111-111111111111',
            sourceQuestionText: 'How would you design a real-time chat system?',
          },
        });
      }
    });

    await waitFor(() => {
      expect(result.current.snapshot.suggestion?.suggestedReply).toMatch(/real-time chat/i);
    });
    expect(result.current.snapshot.pendingRequestId).toBeNull();

    // Second question completes without requiring the prior answer to stay pinned.
    // Even if the status frame is delayed, the new suggestion must replace the old one.
    act(() => {
      for (const listener of listeners) {
        listener({
          type: 'assistance.suggestion',
          payload: {
            streamId,
            requestId: second,
            suggestionId: '22222222-2222-4222-8222-222222222221',
            sourceSegmentIds: ['seg-region'],
            suggestedReply:
              'Use multi-region active-passive failover with synchronous replication and conflict-free failover fencing.',
            responseLanguage: 'en',
            triggerType: 'question',
            requiresPersonalization: false,
            automatic: true,
            questionId: '33111111-1111-4111-8111-111111111111',
            sourceQuestionText:
              'How would you design a multi-region SaaS application that remains available when an entire region goes down?',
          },
        });
      }
    });

    await waitFor(() => {
      expect(result.current.snapshot.suggestion?.requestId).toBe(second);
    });
    expect(result.current.snapshot.suggestion?.sourceQuestionText).toMatch(/multi-region/i);
    expect(result.current.snapshot.suggestion?.suggestedReply).toMatch(/failover|multi-region/i);
    expect(result.current.snapshot.suggestion?.suggestedReply).not.toMatch(/real-time chat/i);
    expect(result.current.snapshot.answerHistory.map((item) => item.requestId)).toEqual(
      expect.arrayContaining([first, second]),
    );

    // Late completion for the first question must not overwrite the second answer.
    act(() => {
      for (const listener of listeners) {
        listener({
          type: 'assistance.suggestion',
          payload: {
            streamId,
            requestId: first,
            suggestionId: '11111111-1111-4111-8111-111111111112',
            sourceSegmentIds: ['seg-chat'],
            suggestedReply: 'LATE chat answer that must not replace multi-region.',
            responseLanguage: 'en',
            triggerType: 'question',
            requiresPersonalization: false,
            automatic: true,
            questionId: '22111111-1111-4111-8111-111111111112',
            sourceQuestionText: 'How would you design a real-time chat system?',
          },
        });
      }
    });

    expect(result.current.snapshot.suggestion?.requestId).toBe(second);
    expect(result.current.snapshot.suggestion?.suggestedReply).not.toMatch(/LATE chat/i);

    act(() => {
      for (const listener of listeners) {
        listener({
          type: 'assistance.status',
          payload: { streamId, requestId: first, phase: 'generating' },
        });
      }
    });

    expect(result.current.snapshot.suggestion?.requestId).toBe(second);
    expect(result.current.snapshot.pendingRequestId).toBeNull();
    expect(result.current.snapshot.suggestion?.suggestedReply).not.toMatch(/LATE chat/i);
  });

  it('clears the prior suggestion when a pending request errors', async () => {
    const { api, listeners } = createApi();
    const streamId = '22222222-2222-4222-8222-222222222222';
    const { result } = renderHook(() =>
      useDesktopAssistance({
        api,
        authenticated: true,
        realtimeSnapshot: connectedRealtime,
        transcriptionSnapshot: {
          ...INITIAL_TRANSCRIPTION_SNAPSHOT,
          streamId,
          streamPhase: 'ready',
        },
      }),
    );

    const first = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const second = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

    act(() => {
      for (const listener of listeners) {
        listener({
          type: 'assistance.suggestion',
          payload: {
            streamId,
            requestId: first,
            suggestionId: '11111111-1111-4111-8111-111111111111',
            sourceSegmentIds: ['seg-1'],
            suggestedReply: 'Prior completed answer about chat.',
            responseLanguage: 'en',
            triggerType: 'question',
            requiresPersonalization: false,
            automatic: true,
            sourceQuestionText: 'Design a chat system',
          },
        });
        listener({
          type: 'assistance.status',
          payload: { streamId, requestId: second, phase: 'generating' },
        });
      }
    });

    expect(result.current.snapshot.pendingRequestId).toBe(second);
    expect(result.current.snapshot.suggestion).toBeNull();

    act(() => {
      for (const listener of listeners) {
        listener({
          type: 'assistance.error',
          payload: {
            streamId,
            requestId: second,
            code: 'ASSISTANCE_INTERNAL_ERROR',
            message: 'Provider failed',
            recoverable: true,
          },
        });
      }
    });

    expect(result.current.snapshot.phase).toBe('error');
    expect(result.current.snapshot.suggestion).toBeNull();
    expect(result.current.snapshot.pendingRequestId).toBeNull();
  });

  it('drops a spoken answer once the transcript moves to a different question', async () => {
    const { api, listeners } = createApi();
    const streamId = '22222222-2222-4222-8222-222222222222';
    const memory =
      'How do you identify a memory leak in production, protect users from downtime, and deploy a fix?';
    const payment =
      'How would you design a distributed payment processing system that handles provider timeouts?';
    const { result, rerender } = renderHook(
      ({ segments }: { segments: { segmentId: string; text: string; revision: number; isFinal: boolean }[] }) =>
        useDesktopAssistance({
          api,
          authenticated: true,
          realtimeSnapshot: connectedRealtime,
          transcriptionSnapshot: {
            ...INITIAL_TRANSCRIPTION_SNAPSHOT,
            streamId,
            streamPhase: 'ready',
            segments,
          },
        }),
      {
        initialProps: {
          segments: [{ segmentId: 'seg-1', text: memory, revision: 1, isFinal: true }],
        },
      },
    );

    act(() => {
      for (const listener of listeners) {
        listener({
          type: 'assistance.suggestion',
          payload: {
            streamId,
            requestId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
            suggestionId: '11111111-1111-4111-8111-111111111111',
            sourceSegmentIds: ['seg-1'],
            suggestedReply: 'Identify the memory leak, protect users from downtime, and deploy a fix.',
            responseLanguage: 'en',
            triggerType: 'question',
            requiresPersonalization: false,
            automatic: true,
            sourceQuestionText: memory,
          },
        });
      }
    });

    await waitFor(() => {
      expect(result.current.snapshot.suggestion?.suggestedReply).toMatch(/memory leak/i);
    });

    rerender({
      segments: [
        { segmentId: 'seg-1', text: memory, revision: 1, isFinal: true },
        { segmentId: 'seg-2', text: payment, revision: 1, isFinal: true },
      ],
    });

    await waitFor(() => {
      expect(result.current.snapshot.suggestion).toBeNull();
    });

    act(() => {
      for (const listener of listeners) {
        listener({
          type: 'assistance.suggestion',
          payload: {
            streamId,
            requestId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
            suggestionId: '22222222-2222-4222-8222-222222222221',
            sourceSegmentIds: ['seg-2'],
            suggestedReply: 'Use idempotency keys and reconcile late payment webhooks.',
            responseLanguage: 'en',
            triggerType: 'question',
            requiresPersonalization: false,
            automatic: true,
            sourceQuestionText: payment,
          },
        });
      }
    });

    await waitFor(() => {
      expect(result.current.snapshot.suggestion?.suggestedReply).toMatch(/webhook/i);
    });
    expect(result.current.snapshot.suggestion?.suggestedReply).not.toMatch(/memory leak/i);
  });

  it('unsubscribes protocol listeners on unmount across repeated mount cycles (Phase 8)', () => {
    const { api, listeners } = createApi();
    for (let i = 0; i < 8; i += 1) {
      const { unmount } = renderHook(() =>
        useDesktopAssistance({
          api,
          authenticated: true,
          realtimeSnapshot: connectedRealtime,
          transcriptionSnapshot: INITIAL_TRANSCRIPTION_SNAPSHOT,
        }),
      );
      expect(listeners.size).toBe(1);
      unmount();
      expect(listeners.size).toBe(0);
    }
  });
});
