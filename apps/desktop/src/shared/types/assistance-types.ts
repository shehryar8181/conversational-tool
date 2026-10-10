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
  readonly phase: AssistanceStatusPhase;
  readonly suggestion: DesktopAssistanceSuggestion | null;
  readonly errorCode: string | null;
  readonly errorMessage: string | null;
  readonly pendingRequestId: string | null;
}

export const INITIAL_ASSISTANCE_SNAPSHOT: DesktopAssistanceSnapshot = {
  automaticEnabled: false,
  disclosureAcknowledged: false,
  conversationMode: 'general',
  responseStyle: 'concise',
  outputLanguage: 'same',
  phase: 'idle',
  suggestion: null,
  errorCode: null,
  errorMessage: null,
  pendingRequestId: null,
};

export interface AssistanceConfigureRequest {
  readonly streamId: string;
  readonly automaticEnabled: boolean;
  readonly conversationMode: AssistanceConversationMode;
  readonly responseStyle: AssistanceResponseStyle;
  readonly outputLanguage: string;
  readonly disclosureAcknowledged: boolean;
}

export interface AssistanceRequestRequest {
  readonly streamId: string;
  readonly requestId: string;
}
