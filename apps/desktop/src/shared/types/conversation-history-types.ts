/**
 * M31 — Conversation history DTOs for desktop IPC / API clients.
 * Distinct from active M30 conversation-session runtime state.
 */

export type ConversationHistoryRequestKind =
  | 'assistance'
  | 'vision'
  | 'screen_coding'
  | 'screen_debugging';

export interface ConversationHistorySessionSummary {
  readonly id: string;
  readonly title: string;
  readonly status: string;
  readonly conversationMode: string | null;
  readonly turnCount: number;
  readonly startedAt: string;
  readonly endedAt: string | null;
  readonly lastActivityAt: string;
}

export interface ConversationHistoryTurn {
  readonly id: string;
  readonly requestId: string;
  readonly turnIndex: number;
  readonly questionText: string;
  readonly answerText: string | null;
  readonly conversationMode: string | null;
  readonly requestKind: string;
  readonly triggerType: string | null;
  readonly automatic: boolean;
  readonly completedAt: string;
}

export interface ConversationHistorySessionDetail extends ConversationHistorySessionSummary {
  readonly turns: readonly ConversationHistoryTurn[];
}

export interface ConversationHistoryListRequest {
  readonly q?: string;
  readonly page?: number;
  readonly pageSize?: number;
}

export interface ConversationHistoryListResult {
  readonly ok: boolean;
  readonly sessions?: readonly ConversationHistorySessionSummary[];
  readonly page?: number;
  readonly pageSize?: number;
  readonly total?: number;
  readonly message?: string;
}

export interface ConversationHistoryDetailResult {
  readonly ok: boolean;
  readonly session?: ConversationHistorySessionDetail;
  readonly message?: string;
}

export interface ConversationHistoryMutationResult {
  readonly ok: boolean;
  readonly session?: ConversationHistorySessionSummary;
  readonly message?: string;
}

export interface ConversationHistoryDeleteResult {
  readonly ok: boolean;
  readonly deleted?: boolean;
  readonly message?: string;
}

export interface RecordConversationHistoryTurnInput {
  readonly sessionId: string;
  readonly requestId: string;
  readonly turnId?: string;
  readonly questionText: string;
  readonly answerText: string | null;
  readonly conversationMode?: string | null;
  readonly requestKind?: ConversationHistoryRequestKind;
  readonly triggerType?: string | null;
  readonly automatic?: boolean;
  readonly completedAt?: string;
}

export interface EnsureConversationHistorySessionInput {
  readonly sessionId: string;
  readonly conversationMode?: string | null;
  readonly startedAt?: string;
}

export interface EndConversationHistorySessionInput {
  readonly sessionId: string;
  readonly endedAt?: string;
}

export interface RecordConversationHistoryTurnResult {
  readonly ok: boolean;
  readonly created?: boolean;
  readonly message?: string;
}
