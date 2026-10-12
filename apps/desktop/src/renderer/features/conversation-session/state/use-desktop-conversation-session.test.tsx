import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { useDesktopConversationSession } from './use-desktop-conversation-session.js';

function createCleanupMocks() {
  return {
    stopListening: vi.fn(async () => undefined),
    clearTranscript: vi.fn(),
    clearAssistanceContext: vi.fn(),
    bindAssistanceSessionGeneration: vi.fn(),
    stopScreenChangeMonitoring: vi.fn(async () => undefined),
    clearScreenCapture: vi.fn(),
  };
}

describe('useDesktopConversationSession', () => {
  it('starts an active session when authenticated', () => {
    const cleanup = createCleanupMocks();
    const { result } = renderHook(() =>
      useDesktopConversationSession({ authenticated: true, cleanup }),
    );

    expect(result.current.snapshot.phase).toBe('active');
    expect(result.current.snapshot.conversationSessionId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
    expect(result.current.snapshot.sessionGeneration).toBe(1);
    expect(result.current.statusLabel).toBe('Session active');
  });

  it('startNewSession cleans resources, bumps generation, and rebinds stale guards', async () => {
    const cleanup = createCleanupMocks();
    const { result } = renderHook(() =>
      useDesktopConversationSession({ authenticated: true, cleanup }),
    );
    const previousId = result.current.snapshot.conversationSessionId;

    await act(async () => {
      await result.current.startNewSession();
    });

    await waitFor(() => {
      expect(result.current.snapshot.phase).toBe('active');
    });

    expect(cleanup.stopListening).toHaveBeenCalledTimes(1);
    expect(cleanup.clearTranscript).toHaveBeenCalledTimes(1);
    expect(cleanup.clearAssistanceContext).toHaveBeenCalledTimes(1);
    expect(cleanup.stopScreenChangeMonitoring).toHaveBeenCalledTimes(1);
    expect(cleanup.clearScreenCapture).toHaveBeenCalledTimes(1);
    expect(cleanup.bindAssistanceSessionGeneration).toHaveBeenCalledWith(2);
    expect(result.current.snapshot.sessionGeneration).toBe(2);
    expect(result.current.snapshot.conversationSessionId).not.toBe(previousId);
    expect(result.current.isCurrentGeneration(1)).toBe(false);
    expect(result.current.isCurrentGeneration(2)).toBe(true);
  });

  it('ignores overlapping startNewSession calls while resetting', async () => {
    let resolveStop: (() => void) | undefined;
    const cleanup = createCleanupMocks();
    cleanup.stopListening = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveStop = resolve;
        }),
    );

    const { result } = renderHook(() =>
      useDesktopConversationSession({ authenticated: true, cleanup }),
    );

    let first: Promise<unknown> | undefined;
    let second: Promise<unknown> | undefined;
    act(() => {
      first = result.current.startNewSession();
      second = result.current.startNewSession();
    });

    expect(cleanup.stopListening).toHaveBeenCalledTimes(1);
    resolveStop?.();
    await act(async () => {
      await Promise.all([first, second]);
    });

    expect(cleanup.bindAssistanceSessionGeneration).toHaveBeenCalledTimes(1);
    expect(result.current.snapshot.sessionGeneration).toBe(2);
  });

  it('endSession cleans up and marks the session ended with a bumped generation', async () => {
    const cleanup = createCleanupMocks();
    const { result } = renderHook(() =>
      useDesktopConversationSession({ authenticated: true, cleanup }),
    );

    await act(async () => {
      await result.current.endSession();
    });

    expect(result.current.snapshot.phase).toBe('ended');
    expect(result.current.snapshot.sessionGeneration).toBe(2);
    expect(result.current.statusLabel).toBe('Session ended');
    expect(cleanup.stopListening).toHaveBeenCalled();
    expect(cleanup.clearAssistanceContext).toHaveBeenCalled();
  });

  it('rejects turn notes when the session has ended', async () => {
    const cleanup = createCleanupMocks();
    const { result } = renderHook(() =>
      useDesktopConversationSession({ authenticated: true, cleanup }),
    );

    await act(async () => {
      await result.current.endSession();
    });

    let turn: ReturnType<typeof result.current.noteTurnStarted> = null;
    act(() => {
      turn = result.current.noteTurnStarted('req-1');
    });
    expect(turn).toBeNull();
  });
});
