import { createAssistanceError } from '../assistance/errors.js';
import type {
  QuestionDetectionRequest,
  QuestionDetectionResult,
  QuestionDetectionService,
} from './types.js';

/**
 * Deterministic question detection for unit/integration tests.
 */
export class FakeQuestionDetectionService implements QuestionDetectionService {
  failWith: Error | null = null;
  autoSkip = false;
  lastRequest: QuestionDetectionRequest | null = null;

  async detect(request: QuestionDetectionRequest): Promise<QuestionDetectionResult> {
    this.lastRequest = request;
    if (request.abortSignal?.aborted) {
      throw createAssistanceError('ASSISTANCE_CANCELLED', 'cancelled');
    }
    if (this.failWith) {
      throw this.failWith;
    }
    if (request.segments.length === 0) {
      throw createAssistanceError('ASSISTANCE_INSUFFICIENT_CONTEXT', 'invalid_output');
    }

    const latest = request.segments[request.segments.length - 1]!;
    const text = latest.text.toLowerCase();
    const looksLikeQuestion =
      text.includes('?') ||
      /^(what|why|how|when|where|who|can|could|would|do|does|is|are)\b/.test(text.trim());

    if (this.autoSkip || (request.automatic && !looksLikeQuestion)) {
      return {
        shouldSuggest: false,
        triggerType: 'none',
        questionText: '',
      };
    }

    return {
      shouldSuggest: true,
      triggerType: looksLikeQuestion ? 'question' : 'conversation_response',
      questionText: latest.text.trim(),
      sourceSegmentId: latest.segmentId,
      responseLanguage:
        request.outputLanguage === 'same' ? (latest.language ?? 'en') : request.outputLanguage,
    };
  }
}
