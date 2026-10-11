import type {
  AssistanceConversationMode,
  AssistanceResponseStyle,
  AssistanceTriggerType,
} from '@project/realtime';

import type { AssistanceTranscriptSegment } from '../assistance/types.js';
import type { SelectedProfileContext } from './profile-context.js';

export type AnswerGenerationStatus = 'completed' | 'failed' | 'cancelled';

/**
 * Provider-neutral answer-generation request (M17).
 * Built from a validated M15 detection result plus bounded transcript context.
 */
export interface AnswerGenerationRequest {
  readonly requestId: string;
  /** Stable server-recognized question / detection id. */
  readonly questionId: string;
  readonly questionText: string;
  readonly triggerType: Exclude<AssistanceTriggerType, 'none'>;
  readonly conversationMode: AssistanceConversationMode;
  readonly responseStyle: AssistanceResponseStyle;
  /** `same` or a language code/label. */
  readonly outputLanguage: string;
  readonly languageHint?: string;
  readonly segments: readonly AssistanceTranscriptSegment[];
  /**
   * Optional M19 selected professional facts. Server-built only; never trust renderer-supplied profile blobs.
   * Resolved once per answer request (immutable snapshot for that generation).
   */
  readonly profileContext?: SelectedProfileContext | null;
  readonly abortSignal?: AbortSignal;
  /** Optional incremental answer-text callback (provider-neutral streaming). */
  readonly onDelta?: (delta: string) => void;
}

export interface AnswerGenerationResult {
  readonly answerId: string;
  readonly questionId: string;
  readonly status: AnswerGenerationStatus;
  readonly answerText: string;
  readonly responseLanguage?: string;
  readonly requiresPersonalization: boolean;
  readonly usage?: {
    readonly inputTokens?: number;
    readonly outputTokens?: number;
    readonly totalTokens?: number;
  };
}

export interface AnswerEngine {
  generate(request: AnswerGenerationRequest): Promise<AnswerGenerationResult>;
}
