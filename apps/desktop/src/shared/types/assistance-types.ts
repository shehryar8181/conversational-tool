import type {
  AssistanceConversationMode,
  AssistanceResponseStyle,
  AssistanceStatusPhase,
  AssistanceTriggerType,
} from '@project/realtime';

export interface DesktopAssistanceSuggestion {
  readonly suggestionId: string;
  readonly requestId: string;
  readonly suggestedReply: string;
  readonly responseLanguage?: string;
  readonly triggerType: AssistanceTriggerType;
  readonly requiresPersonalization: boolean;
  readonly automatic: boolean;
  readonly sourceSegmentIds: readonly string[];
  readonly questionId?: string;
  readonly sourceQuestionText?: string;
  /** True while streaming deltas; cleared when the final suggestion arrives. */
  readonly streaming?: boolean;
}

export interface DesktopAssistanceSnapshot {
  readonly automaticEnabled: boolean;
  readonly disclosureAcknowledged: boolean;
  readonly conversationMode: AssistanceConversationMode;
  readonly responseStyle: AssistanceResponseStyle;
  readonly outputLanguage: string;
  /** M32: transcription input language (`auto` or concrete tag). Independent of reply language. */
  readonly inputLanguage: string;
  readonly phase: AssistanceStatusPhase;
  /** Current in-flight or latest suggestion (may be streaming). */
  readonly suggestion: DesktopAssistanceSuggestion | null;
  /** Bounded session history of completed answers (not persisted). */
  readonly answerHistory: readonly DesktopAssistanceSuggestion[];
  readonly errorCode: string | null;
  readonly errorMessage: string | null;
  readonly pendingRequestId: string | null;
  /**
   * Latest live-screen understanding summary for this session (no image bytes).
   * Synced to the API via assistance.configure when listening is active.
   */
  readonly screenContextSummary: string | null;
}

/** In-memory defaults before loading persisted preferences. */
export const INITIAL_ASSISTANCE_SNAPSHOT: DesktopAssistanceSnapshot = {
  automaticEnabled: true,
  disclosureAcknowledged: false,
  conversationMode: 'general',
  responseStyle: 'concise',
  outputLanguage: 'same',
  inputLanguage: 'auto',
  phase: 'idle',
  suggestion: null,
  answerHistory: [],
  errorCode: null,
  errorMessage: null,
  pendingRequestId: null,
  screenContextSummary: null,
};

export const MAX_ASSISTANCE_ANSWER_HISTORY = 24;

export interface AssistanceConfigureRequest {
  readonly streamId: string;
  readonly automaticEnabled: boolean;
  readonly conversationMode: AssistanceConversationMode;
  readonly responseStyle: AssistanceResponseStyle;
  readonly outputLanguage: string;
  readonly disclosureAcknowledged: boolean;
  /** Optional live-screen context summary; empty string clears server context. */
  readonly screenContextSummary?: string;
}

export interface AssistanceRequestRequest {
  readonly streamId: string;
  readonly requestId: string;
  /** Optional explicit manual instruction (M34 meeting summary / action items). */
  readonly instruction?: string;
}
