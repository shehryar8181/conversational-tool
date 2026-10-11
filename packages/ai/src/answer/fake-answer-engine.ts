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
  if (/distributed locking|idempotency|payment retries/i.test(q)) {
    return [
      'Use a Redis lock with a short TTL plus an idempotency key per payment attempt so retries do not double-charge.',
      'The lock prevents concurrent workers from processing the same payment; the idempotency key makes safe retries at-least-once rather than true exactly-once.',
      'If one payment times out, release or let the lock expire, then retry with the same idempotency key and check the processor status before charging again.',
      'Trade-off: short TTLs reduce stuck locks but need fencing or ownership tokens so a late holder cannot commit after expiry.',
    ].join(' ');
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
