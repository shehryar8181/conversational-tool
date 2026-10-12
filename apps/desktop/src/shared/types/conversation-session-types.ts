/**
 * M30 — Active conversation-session state (desktop-owned, in-memory).
 * Distinct from auth sessions, realtime connectionId, and transcription streamId.
 * Does not implement M31 conversation history persistence.
 */

export const CONVERSATION_SESSION_PHASES = [
  'idle',
  'active',
  'resetting',
  'ended',
] as const;

export type ConversationSessionPhase = (typeof CONVERSATION_SESSION_PHASES)[number];

/**
 * Active turn within a conversation session.
 * Distinct from partial transcript updates and streaming answer chunks.
 */
export const CONVERSATION_TURN_PHASES = [
  'idle',
  'receiving',
  'processing',
  'streaming',
  'completed',
  'canceled',
  'failed',
  'superseded',
] as const;

export type ConversationTurnPhase = (typeof CONVERSATION_TURN_PHASES)[number];

export interface DesktopConversationTurnSnapshot {
  readonly turnId: string;
  readonly phase: ConversationTurnPhase;
  readonly requestId: string | null;
  readonly createdAtMs: number;
}

export interface DesktopConversationSessionSnapshot {
  /** Stable identity for the current conversation session (not auth/device/WS). */
  readonly conversationSessionId: string;
  readonly phase: ConversationSessionPhase;
  /**
   * Monotonic generation bumped on every new-session/reset.
   * Asynchronous completions with an older generation are discarded.
   */
  readonly sessionGeneration: number;
  readonly activeTurn: DesktopConversationTurnSnapshot | null;
  readonly startedAtMs: number | null;
  readonly endedAtMs: number | null;
}

export const INITIAL_CONVERSATION_SESSION_SNAPSHOT: DesktopConversationSessionSnapshot = {
  conversationSessionId: '',
  phase: 'idle',
  sessionGeneration: 0,
  activeTurn: null,
  startedAtMs: null,
  endedAtMs: null,
};
