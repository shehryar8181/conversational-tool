import { randomUUID } from 'node:crypto';

import { createAssistanceError } from '../assistance/errors.js';
import { validateAnswerRequest } from './answer-service.js';
import type { AnswerEngine, AnswerGenerationRequest, AnswerGenerationResult } from './types.js';

/**
 * Deterministic answer engine for unit/integration tests.
 */
export class FakeAnswerEngine implements AnswerEngine {
  failWith: Error | null = null;
  lastRequest: AnswerGenerationRequest | null = null;
  delayMs = 0;

  async generate(request: AnswerGenerationRequest): Promise<AnswerGenerationResult> {
    this.lastRequest = request;
    validateAnswerRequest(request);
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

    const needsPersonal = /experience|yourself|your background|tell me about you/i.test(
      request.questionText,
    );
    return {
      answerId: randomUUID(),
      questionId: request.questionId,
      status: 'completed',
      answerText: needsPersonal
        ? 'I can share [describe a relevant project] that shows how I approach this.'
        : `Here is a concise answer to: ${request.questionText.slice(0, 80)}`,
      responseLanguage:
        request.outputLanguage === 'same' ? (request.languageHint ?? 'en') : request.outputLanguage,
      requiresPersonalization: needsPersonal,
    };
  }
}
