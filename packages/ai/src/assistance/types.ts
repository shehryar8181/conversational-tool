import type {
  AssistanceConversationMode,
  AssistanceResponseStyle,
  AssistanceTriggerType,
} from '@project/realtime';

export interface AssistanceTranscriptSegment {
  readonly segmentId: string;
  readonly text: string;
  readonly language?: string;
  readonly finalizedAtMs: number;
}

export interface AssistanceGenerationRequest {
  readonly requestId: string;
  readonly automatic: boolean;
  readonly conversationMode: AssistanceConversationMode;
  readonly responseStyle: AssistanceResponseStyle;
  /** `same` or a language code/label. */
  readonly outputLanguage: string;
  readonly segments: readonly AssistanceTranscriptSegment[];
  readonly abortSignal?: AbortSignal;
}

export interface AssistanceGenerationResult {
  readonly shouldSuggest: boolean;
  readonly triggerType: AssistanceTriggerType;
  readonly suggestedReply: string;
  readonly responseLanguage?: string;
  readonly requiresPersonalization: boolean;
}

export interface ConversationAssistanceService {
  generate(request: AssistanceGenerationRequest): Promise<AssistanceGenerationResult>;
}

export type AssistanceProviderFailureCategory =
  | 'missing_configuration'
  | 'provider_auth'
  | 'unsupported_configuration'
  | 'rate_limited'
  | 'timeout'
  | 'invalid_output'
  | 'cancelled'
  | 'provider_unavailable';
