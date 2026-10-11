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

    const needsPersonal =
      /experience|yourself|your background|tell me about you|time you led/i.test(
        request.questionText,
      );
    return {
      answerId: randomUUID(),
      questionId: request.questionId,
      status: 'completed',
      answerText: needsPersonal
        ? 'I can share [describe a relevant project] that shows how I approach this.'
        : naturalFakeAnswer(request),
      responseLanguage:
        request.outputLanguage === 'same' ? (request.languageHint ?? 'en') : request.outputLanguage,
      requiresPersonalization: needsPersonal,
    };
  }
}

function naturalFakeAnswer(request: AnswerGenerationRequest): string {
  const q = request.questionText.trim();
  if (/authentication and authorization/i.test(q)) {
    return request.responseStyle === 'concise'
      ? 'Authentication verifies who you are; authorization decides what you can do.'
      : 'Authentication verifies who you are; authorization decides what you can do. You authenticate first, then authorize actions against that identity.';
  }
  if (/http stand/i.test(q)) {
    return 'HTTP stands for Hypertext Transfer Protocol.';
  }
  // Direct reply without echoing the question or empty filler.
  if (request.responseStyle === 'detailed') {
    return 'The main point is to address the request clearly, then add only the detail that helps the listener act on it.';
  }
  if (request.responseStyle === 'balanced') {
    return 'The short answer is to respond directly, then add a brief reason when it helps.';
  }
  return 'Respond directly to the point, without extra preamble.';
}
