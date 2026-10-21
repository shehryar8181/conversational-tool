import type {
  AssistanceConversationMode,
  AssistanceResponseStyle,
  AssistanceTriggerType,
  AssistanceUtteranceCompleteness,
} from '@project/realtime';

import type { SelectedProfileContext, UserProfileFacts } from '../answer/profile-context.js';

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
  /**
   * Segment ids that belong to the current pending logical turn (M15 continuation).
   * When present, question assembly and context selection prioritize these over older turns.
   */
  readonly currentTurnSegmentIds?: readonly string[];
  /**
   * Optional explicit manual instruction (M34 meeting summary / action items).
   * When set on a non-automatic request, used as the question text with transcript context.
   */
  readonly instruction?: string | null;
  /**
   * Optional M19 professional profile snapshot for this request.
   * Built server-side from the authenticated user; omitted when personalization is off.
   */
  readonly profileFacts?: UserProfileFacts | null;
  /**
   * Optional concise screen-understanding summary from live screen capture (no image bytes).
   * Propagated into answer generation so spoken questions can use visible problem context.
   */
  readonly screenContextSummary?: string | null;
  readonly abortSignal?: AbortSignal;
  /** Optional lifecycle hook for evaluating → generating transitions (M17). */
  readonly onPhase?: (phase: 'evaluating' | 'generating') => void;
  /** Optional incremental answer text while the answer engine streams. */
  readonly onAnswerDelta?: (delta: string) => void;
}

export type { SelectedProfileContext, UserProfileFacts };

export interface AssistanceGenerationResult {
  readonly shouldSuggest: boolean;
  readonly triggerType: AssistanceTriggerType;
  readonly suggestedReply: string;
  readonly responseLanguage?: string;
  readonly requiresPersonalization: boolean;
  /** Stable id for the detected question when an answer was generated (M17). */
  readonly questionId?: string;
  /** Finalized question text associated with the answer (M17). */
  readonly sourceQuestionText?: string;
  /** Stable answer id from the answer engine (M17). */
  readonly answerId?: string;
  /** Provider response id for the answer call, when available. */
  readonly providerRequestId?: string;
  /** Completeness assessment from M15; gates automatic M17 dispatch. */
  readonly utteranceCompleteness?: AssistanceUtteranceCompleteness;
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
