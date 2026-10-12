/**
 * Pure M30 conversation-session lifecycle helpers (deterministic, testable).
 */

import type {
  ConversationSessionPhase,
  ConversationTurnPhase,
  DesktopConversationSessionSnapshot,
  DesktopConversationTurnSnapshot,
} from '../../../../shared/types/conversation-session-types.js';

export function canAcceptTurns(phase: ConversationSessionPhase): boolean {
  return phase === 'active' || phase === 'idle';
}

export function isStaleSessionGeneration(
  currentGeneration: number,
  eventGeneration: number,
): boolean {
  return eventGeneration !== currentGeneration;
}

/** Valid session transitions for start / end / reset. */
export function canTransitionSession(
  from: ConversationSessionPhase,
  to: ConversationSessionPhase,
): boolean {
  if (from === to) {
    return true;
  }
  switch (from) {
    case 'idle':
      return to === 'active' || to === 'resetting' || to === 'ended';
    case 'active':
      return to === 'resetting' || to === 'ended';
    case 'resetting':
      return to === 'active' || to === 'idle' || to === 'ended';
    case 'ended':
      return to === 'active' || to === 'idle' || to === 'resetting';
    default:
      return false;
  }
}

export function canTransitionTurn(from: ConversationTurnPhase, to: ConversationTurnPhase): boolean {
  if (from === to) {
    return true;
  }
  const allowed: Record<ConversationTurnPhase, readonly ConversationTurnPhase[]> = {
    idle: ['receiving', 'processing'],
    receiving: ['processing', 'canceled', 'superseded', 'idle'],
    processing: ['streaming', 'completed', 'canceled', 'failed', 'superseded'],
    streaming: ['completed', 'canceled', 'failed', 'superseded'],
    completed: ['superseded'],
    canceled: [],
    failed: [],
    superseded: [],
  };
  return allowed[from]?.includes(to) ?? false;
}

export function createActiveSession(options: {
  readonly conversationSessionId: string;
  readonly sessionGeneration: number;
  readonly startedAtMs: number;
}): DesktopConversationSessionSnapshot {
  return {
    conversationSessionId: options.conversationSessionId,
    phase: 'active',
    sessionGeneration: options.sessionGeneration,
    activeTurn: null,
    startedAtMs: options.startedAtMs,
    endedAtMs: null,
  };
}

export function endSessionSnapshot(
  current: DesktopConversationSessionSnapshot,
  endedAtMs: number,
): DesktopConversationSessionSnapshot {
  return {
    ...current,
    phase: 'ended',
    activeTurn: null,
    endedAtMs,
  };
}

export function beginTurn(options: {
  readonly turnId: string;
  readonly requestId?: string | null;
  readonly createdAtMs: number;
  readonly phase?: ConversationTurnPhase;
}): DesktopConversationTurnSnapshot {
  return {
    turnId: options.turnId,
    requestId: options.requestId ?? null,
    phase: options.phase ?? 'processing',
    createdAtMs: options.createdAtMs,
  };
}

/**
 * Mode changes, capture replacement, and transport reconnects must not imply a new session.
 * This helper documents the intentional non-transitions for tests.
 */
export function doesActionCreateNewSession(
  action:
    | 'mode_change'
    | 'capture_replace'
    | 'transport_reconnect'
    | 'partial_transcript'
    | 'answer_delta'
    | 'new_session'
    | 'end_session'
    | 'reset_session',
): boolean {
  return action === 'new_session' || action === 'reset_session';
}
