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
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(resolve, this.delayMs);
        const onAbort = () => {
          clearTimeout(timer);
          reject(createAssistanceError('ASSISTANCE_CANCELLED', 'cancelled'));
        };
        if (request.abortSignal) {
          if (request.abortSignal.aborted) {
            onAbort();
            return;
          }
          request.abortSignal.addEventListener('abort', onAbort, { once: true });
        }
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
  if (/distributed locking|idempotency|payment|bullmq|horizontally scaled/i.test(q)) {
    return [
      'Derive a stable idempotency key for one logical payment operation so duplicate HTTP requests, queue deliveries, and retries map to the same business action — not every touch of an order.',
      'Atomically claim that operation in Redis (for example SET NX with a lease) and keep durable operation state such as pending, processing, succeeded, or retryable failed; a check-then-set race is unsafe, and a short-lived lock alone is not the durable success record.',
      'If a worker pauses past lock expiry, another worker may acquire the lease; use ownership-token conditional release and fencing or versioned conditional writes so a stale worker cannot commit after losing the lock. Redlock or an expiring Redis lock does not automatically prevent every stale-worker race.',
      'Pass the same idempotency key to the payment provider; after a timeout the charge may already have succeeded remotely, so retries must reconcile provider state rather than blindly charging again. Redis fencing alone cannot stop a double charge if the provider lacks idempotency.',
      'On crash or abandoned processing, recover operation state, bound retries, and treat BullMQ queue deduplication as an optimization, not the sole correctness guarantee.',
      'Overall this yields at-least-once processing with strong duplicate suppression under the coordination model — it does not mean a Redis distributed lock by itself guarantees exactly-once external payment side effects under all network and lease-expiry failures.',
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
