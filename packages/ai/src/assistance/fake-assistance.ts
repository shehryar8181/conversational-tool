import { randomUUID } from 'node:crypto';

import { looksLikeIncompleteUtterance } from '../detection/incomplete-heuristic.js';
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
    const combined = request.segments
      .map((segment) => segment.text.trim())
      .filter(Boolean)
      .join(' ')
      .trim();
    const text = combined.toLowerCase();
    const looksLikeQuestion =
      text.includes('?') ||
      /^(what|why|how|when|where|who|can|could|would|do|does|is|are)\b/.test(text.trim());

    request.onPhase?.('evaluating');

    if (request.automatic && looksLikeIncompleteUtterance(combined)) {
      return {
        shouldSuggest: false,
        triggerType: 'none',
        suggestedReply: '',
        requiresPersonalization: false,
        sourceQuestionText: latest.text.trim(),
        utteranceCompleteness: 'incomplete',
      };
    }

    if (this.autoSkip || (request.automatic && !looksLikeQuestion)) {
      return {
        shouldSuggest: false,
        triggerType: 'none',
        suggestedReply: '',
        requiresPersonalization: false,
        utteranceCompleteness: 'not_eligible',
      };
    }

    request.onPhase?.('generating');

    const needsPersonal = /experience|yourself|your background|tell me about you/.test(text);
    return {
      shouldSuggest: true,
      triggerType: looksLikeQuestion ? 'question' : 'conversation_response',
      suggestedReply: needsPersonal
        ? 'I can share [describe a relevant project] that shows how I approach this.'
        : `Here is a concise reply based on the latest point.`,
      responseLanguage:
        request.outputLanguage === 'same' ? (latest.language ?? 'en') : request.outputLanguage,
      requiresPersonalization: needsPersonal,
      questionId: randomUUID(),
      sourceQuestionText: combined || latest.text.trim(),
      answerId: randomUUID(),
      utteranceCompleteness: 'complete',
    };
  }
}
