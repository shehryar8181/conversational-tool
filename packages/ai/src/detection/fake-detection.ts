import { createAssistanceError } from '../assistance/errors.js';
import { looksLikeIncompleteUtterance } from './incomplete-heuristic.js';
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
  /** Force completeness for tests; null uses heuristics. */
  forceCompleteness: QuestionDetectionResult['utteranceCompleteness'] | null = null;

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
    const combined = request.segments
      .map((segment) => segment.text.trim())
      .filter(Boolean)
      .join(' ')
      .trim();
    const text = combined.toLowerCase();
    const looksLikeQuestion =
      text.includes('?') ||
      /^(what|why|how|when|where|who|can|could|would|do|does|is|are)\b/.test(text.trim()) ||
      // Behavioral (M20), system-design (M22), coding (M23), and debugging (M24) prompts often omit "?".
      /\b(tell me about a time|describe a time|give me an example|have you ever|walk me through a time|design (a|an|the)|how would you (design|build|architect|scale)|system design|implement|write a function|solve|reverse a linked list|find two numbers|debug|diagnose|root cause|stack trace|why does this|indexerror|typeerror|failed test)\b/.test(
        text,
      );
    const incomplete =
      this.forceCompleteness === 'incomplete' ||
      this.forceCompleteness === 'ambiguous' ||
      (this.forceCompleteness === null && looksLikeIncompleteUtterance(combined));

    if (incomplete) {
      return {
        shouldSuggest: false,
        triggerType: 'none',
        // Provisional text keeps the full chronological assembly, not only the newest fragment.
        questionText: combined || latest.text.trim(),
        sourceSegmentId: latest.segmentId,
        utteranceCompleteness: this.forceCompleteness === 'ambiguous' ? 'ambiguous' : 'incomplete',
        responseLanguage:
          request.outputLanguage === 'same' ? (latest.language ?? 'en') : request.outputLanguage,
      };
    }

    if (
      this.forceCompleteness === 'not_eligible' ||
      this.autoSkip ||
      (request.automatic && !looksLikeQuestion)
    ) {
      return {
        shouldSuggest: false,
        triggerType: 'none',
        questionText: '',
        utteranceCompleteness: 'not_eligible',
      };
    }

    return {
      shouldSuggest: true,
      triggerType: looksLikeQuestion ? 'question' : 'conversation_response',
      questionText: combined || latest.text.trim(),
      sourceSegmentId: latest.segmentId,
      utteranceCompleteness: 'complete',
      responseLanguage:
        request.outputLanguage === 'same' ? (latest.language ?? 'en') : request.outputLanguage,
    };
  }
}
