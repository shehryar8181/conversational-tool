import type {
  AssistanceConversationMode,
  AssistanceResponseStyle,
  AssistanceTriggerType,
  AssistanceUtteranceCompleteness,
} from '@project/realtime';

import type { AssistanceTranscriptSegment } from '../assistance/types.js';

export interface QuestionDetectionRequest {
  readonly requestId: string;
  readonly automatic: boolean;
  readonly conversationMode: AssistanceConversationMode;
  readonly responseStyle: AssistanceResponseStyle;
  readonly outputLanguage: string;
  readonly segments: readonly AssistanceTranscriptSegment[];
  /** Optional explicit manual instruction (e.g. M34 meeting notes). */
  readonly instruction?: string | null;
  readonly abortSignal?: AbortSignal;
}

export interface QuestionDetectionResult {
  readonly shouldSuggest: boolean;
  readonly triggerType: AssistanceTriggerType;
  /** Finalized question/request text identified from context; empty when skipped. */
  readonly questionText: string;
  /** Primary finalized segment that contains the question, when identifiable. */
  readonly sourceSegmentId?: string;
  readonly responseLanguage?: string;
  /** Whether the logical utterance is ready for automatic answering. */
  readonly utteranceCompleteness: AssistanceUtteranceCompleteness;
}

export interface QuestionDetectionService {
  detect(request: QuestionDetectionRequest): Promise<QuestionDetectionResult>;
}
