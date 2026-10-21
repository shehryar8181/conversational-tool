import type {
  AssistanceConversationMode,
  AssistanceResponseStyle,
  AssistanceTriggerType,
} from '@project/realtime';

import type { TextInputImageMimeType } from '../provider/types.js';
import type { AssistanceTranscriptSegment } from '../assistance/types.js';
import type { SelectedProfileContext } from './profile-context.js';

export type AnswerGenerationStatus = 'completed' | 'failed' | 'cancelled';

/**
 * Explicit M25 capture image attached for Vision Understanding (M27),
 * Screen Coding Assistance (M28), or Screen Debugging Assistance (M29).
 * Transient request payload only — never persist or log `bytes`.
 */
export interface AnswerScreenImage {
  readonly captureId: string;
  readonly mimeType: TextInputImageMimeType;
  readonly bytes: Uint8Array;
  readonly width: number;
  readonly height: number;
}

/**
 * Why a screenshot is attached to an answer request.
 * Defaults to `understand` (M27) when `screenImage` is present and `screenTask` is omitted.
 */
export type AnswerScreenTask = 'understand' | 'coding' | 'debugging';

/**
 * Provider-neutral answer-generation request (M17).
 * Built from a validated M15 detection result plus bounded transcript context.
 * Optional `screenImage` enables explicit multimodal screen requests (M27–M29).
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
  /**
   * Optional screenshot. Present only for explicit user-initiated M27–M29 requests.
   * Must not be included in ordinary text-answer generation.
   */
  readonly screenImage?: AnswerScreenImage | null;
  /**
   * Multimodal screen purpose. Omit or `understand` for M27; `coding` for M28; `debugging` for M29.
   * Does not change the user's persisted conversation-mode preference.
   */
  readonly screenTask?: AnswerScreenTask | null;
  /**
   * Concise session-scoped screen understanding text (no raw image bytes).
   * Used with spoken/transcript questions so answers can reference the visible problem.
   */
  readonly screenContextSummary?: string | null;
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
  /** Provider response id for this generation, when the adapter returns one. */
  readonly providerRequestId?: string;
  readonly usage?: {
    readonly inputTokens?: number;
    readonly outputTokens?: number;
    readonly totalTokens?: number;
  };
}

export interface AnswerEngine {
  generate(request: AnswerGenerationRequest): Promise<AnswerGenerationResult>;
}
