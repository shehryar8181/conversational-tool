import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { DesktopConversationSessionSnapshot } from '../../../../shared/types/conversation-session-types.js';
import { INITIAL_CONVERSATION_SESSION_SNAPSHOT } from '../../../../shared/types/conversation-session-types.js';
import { randomUUID } from '../../../lib/random-uuid.js';
import { desktopProductAnalytics } from '../../product-analytics/lib/product-analytics-tracker.js';
import {
  beginTurn,
  canAcceptTurns,
  createActiveSession,
  endSessionSnapshot,
  isStaleSessionGeneration,
} from '../lib/conversation-session.js';

function durationBucket(durationMs: number): 'under_1m' | '1_to_5m' | '5_to_15m' | 'over_15m' {
  if (durationMs < 60_000) return 'under_1m';
  if (durationMs < 5 * 60_000) return '1_to_5m';
  if (durationMs < 15 * 60_000) return '5_to_15m';
  return 'over_15m';
}

export interface ConversationSessionCleanupHandlers {
  /** Stop transcription so server stream assistance context is cleared. */
  readonly stopListening: () => void | Promise<void>;
  readonly clearTranscript: () => void;
  /** Clear answers/errors while preserving saved mode preferences. */
  readonly clearAssistanceContext: () => void;
  /** Re-bind assistance stale guards to the new session generation after reset. */
  readonly bindAssistanceSessionGeneration?: (generation: number) => void;
  readonly stopScreenChangeMonitoring: () => void | Promise<void>;
  readonly clearScreenCapture: () => void;
  /** Clear transient language-barrier translations (M33). */
  readonly clearLanguageBarrier?: () => void;
}

export interface UseDesktopConversationSessionOptions {
  readonly authenticated: boolean;
  readonly cleanup: ConversationSessionCleanupHandlers;
}

function createFreshSession(generation: number): DesktopConversationSessionSnapshot {
  return createActiveSession({
    conversationSessionId: randomUUID(),
    sessionGeneration: generation,
    startedAtMs: Date.now(),
  });
}

/**
 * Canonical owner of active conversation-session identity and generation (M30).
 * Auth, realtime connection, and transcription stream remain separate identities.
 */
export function useDesktopConversationSession({
  authenticated,
  cleanup,
}: UseDesktopConversationSessionOptions) {
  const [snapshot, setSnapshot] = useState<DesktopConversationSessionSnapshot>(() =>
    authenticated
      ? createFreshSession(1)
      : { ...INITIAL_CONVERSATION_SESSION_SNAPSHOT, conversationSessionId: randomUUID() },
  );
  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;
  const cleanupRef = useRef(cleanup);
  cleanupRef.current = cleanup;
  const resettingRef = useRef(false);

  useEffect(() => {
    if (!authenticated) {
      desktopProductAnalytics.invalidateConsent();
      setSnapshot({
        ...INITIAL_CONVERSATION_SESSION_SNAPSHOT,
        conversationSessionId: randomUUID(),
        phase: 'ended',
        endedAtMs: Date.now(),
      });
      return;
    }
    if (snapshotRef.current.phase === 'ended' || snapshotRef.current.sessionGeneration === 0) {
      const next = createFreshSession(Math.max(1, snapshotRef.current.sessionGeneration + 1));
      setSnapshot(next);
      void desktopProductAnalytics.track({ name: 'product_session_started', properties: {} });
    }
  }, [authenticated]);

  const runCleanup = useCallback(async () => {
    const handlers = cleanupRef.current;
    await Promise.resolve(handlers.stopListening());
    handlers.clearTranscript();
    handlers.clearAssistanceContext();
    await Promise.resolve(handlers.stopScreenChangeMonitoring());
    handlers.clearScreenCapture();
    handlers.clearLanguageBarrier?.();
  }, []);

  /**
   * Explicit New session / Reset: end prior context, clean resources, start a new identity.
   * Does not change auth, saved preferences, or create conversation history (M31).
   */
  const startNewSession = useCallback(async () => {
    if (resettingRef.current) {
      return snapshotRef.current;
    }
    resettingRef.current = true;
    const nextGeneration = snapshotRef.current.sessionGeneration + 1;
    setSnapshot((current) => ({
      ...current,
      phase: 'resetting',
      activeTurn: null,
    }));

    const prior = snapshotRef.current;
    try {
      await runCleanup();
    } finally {
      if (prior.phase === 'active' && prior.startedAtMs) {
        void desktopProductAnalytics.track({
          name: 'product_session_completed',
          properties: {
            durationBucket: durationBucket(Date.now() - prior.startedAtMs),
          },
        });
      }
      const next = createFreshSession(nextGeneration);
      snapshotRef.current = next;
      setSnapshot(next);
      cleanupRef.current.bindAssistanceSessionGeneration?.(nextGeneration);
      resettingRef.current = false;
      void desktopProductAnalytics.track({ name: 'product_session_started', properties: {} });
    }
    return snapshotRef.current;
  }, [runCleanup]);

  const endSession = useCallback(async () => {
    if (snapshotRef.current.phase === 'ended') {
      return snapshotRef.current;
    }
    const prior = snapshotRef.current;
    setSnapshot((current) => ({ ...current, phase: 'resetting', activeTurn: null }));
    try {
      await runCleanup();
    } finally {
      const next = endSessionSnapshot(snapshotRef.current, Date.now());
      // Keep generation bump so late events after end are stale even before a new start.
      const ended: DesktopConversationSessionSnapshot = {
        ...next,
        sessionGeneration: snapshotRef.current.sessionGeneration + 1,
      };
      snapshotRef.current = ended;
      setSnapshot(ended);
      if (prior.phase === 'active' && prior.startedAtMs) {
        void desktopProductAnalytics.track({
          name: 'product_session_completed',
          properties: {
            durationBucket: durationBucket(Date.now() - prior.startedAtMs),
          },
        });
      }
    }
    return snapshotRef.current;
  }, [runCleanup]);

  const noteTurnStarted = useCallback((requestId: string) => {
    if (!canAcceptTurns(snapshotRef.current.phase)) {
      return null;
    }
    const turn = beginTurn({
      turnId: randomUUID(),
      requestId,
      createdAtMs: Date.now(),
      phase: 'processing',
    });
    setSnapshot((current) => {
      const next = { ...current, phase: 'active' as const, activeTurn: turn };
      snapshotRef.current = next;
      return next;
    });
    return turn;
  }, []);

  const noteTurnStreaming = useCallback((requestId: string) => {
    setSnapshot((current) => {
      if (!current.activeTurn || current.activeTurn.requestId !== requestId) {
        return current;
      }
      if (current.activeTurn.phase === 'canceled' || current.activeTurn.phase === 'superseded') {
        return current;
      }
      const next = {
        ...current,
        activeTurn: { ...current.activeTurn, phase: 'streaming' as const },
      };
      snapshotRef.current = next;
      return next;
    });
  }, []);

  const noteTurnCompleted = useCallback((requestId: string) => {
    setSnapshot((current) => {
      if (!current.activeTurn || current.activeTurn.requestId !== requestId) {
        return current;
      }
      const next = {
        ...current,
        activeTurn: { ...current.activeTurn, phase: 'completed' as const },
      };
      snapshotRef.current = next;
      return next;
    });
  }, []);

  const noteTurnFailedOrCanceled = useCallback(
    (requestId: string, phase: 'failed' | 'canceled') => {
      setSnapshot((current) => {
        if (!current.activeTurn || current.activeTurn.requestId !== requestId) {
          return current;
        }
        const next = {
          ...current,
          activeTurn: { ...current.activeTurn, phase },
        };
        snapshotRef.current = next;
        return next;
      });
    },
    [],
  );

  const isCurrentGeneration = useCallback((generation: number) => {
    return !isStaleSessionGeneration(snapshotRef.current.sessionGeneration, generation);
  }, []);

  const statusLabel = useMemo(() => {
    switch (snapshot.phase) {
      case 'active':
        return 'Session active';
      case 'resetting':
        return 'Starting new session…';
      case 'ended':
        return 'Session ended';
      case 'idle':
      default:
        return 'Session ready';
    }
  }, [snapshot.phase]);

  return {
    snapshot,
    statusLabel,
    startNewSession,
    endSession,
    noteTurnStarted,
    noteTurnStreaming,
    noteTurnCompleted,
    noteTurnFailedOrCanceled,
    isCurrentGeneration,
    getSessionGeneration: () => snapshotRef.current.sessionGeneration,
    getConversationSessionId: () => snapshotRef.current.conversationSessionId,
  };
}

export type DesktopConversationSessionApi = ReturnType<typeof useDesktopConversationSession>;
