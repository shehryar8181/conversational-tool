import type {
  AssistanceGenerationRequest,
  AssistanceGenerationResult,
  ConversationAssistanceService,
} from './types.js';
import { createAssistanceError } from './errors.js';

/**
 * Deterministic assistance service for unit/integration tests.
 */
export class FakeConversationAssistanceService implements ConversationAssistanceService {
  failWith: Error | null = null;
  delayMs = 0;
  lastRequest: AssistanceGenerationRequest | null = null;
  autoSkip = false;

  async generate(request: AssistanceGenerationRequest): Promise<AssistanceGenerationResult> {
    this.lastRequest = request;
    if (request.abortSignal?.aborted) {
      throw createAssistanceError('ASSISTANCE_CANCELLED', 'cancelled');
    }
    if (this.delayMs > 0) {
      await new Promise<void>((resolve) => {
        setTimeout(resolve, this.delayMs);
      });
    }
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

    request.onPhase?.('evaluating');

    if (this.autoSkip || (request.automatic && !looksLikeQuestion)) {
      return {
        shouldSuggest: false,
        triggerType: 'none',
        suggestedReply: '',
        requiresPersonalization: false,
      };
    }

    request.onPhase?.('generating');

    const needsPersonal = /experience|yourself|your background|tell me about you/.test(text);
    const questionId = '00000000-0000-4000-8000-0000000000f1';
    return {
      shouldSuggest: true,
      triggerType: looksLikeQuestion ? 'question' : 'conversation_response',
      suggestedReply: needsPersonal
        ? 'I can share [describe a relevant project] that shows how I approach this.'
        : `Here is a concise reply based on the latest point.`,
      responseLanguage:
        request.outputLanguage === 'same' ? (latest.language ?? 'en') : request.outputLanguage,
      requiresPersonalization: needsPersonal,
      questionId,
      sourceQuestionText: latest.text.trim(),
      answerId: '00000000-0000-4000-8000-0000000000f2',
    };
  }
}
