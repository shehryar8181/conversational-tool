import { describe, expect, it } from 'vitest';

import { FakeAnswerEngine } from './fake-answer-engine.js';
import {
  DISTRIBUTED_LOCKING_IDEMPOTENCY_QUESTION,
  evaluateDistributedLockingIdempotencyCoverage,
  looksExcessivelyLongForSimple,
  looksTooShallowForComplex,
} from './answer-completeness-eval.js';
import { buildAnswerInput } from './prompt.js';

describe('evaluateDistributedLockingIdempotencyCoverage', () => {
  it('fails a shallow Redlock-only overview', () => {
    const shallow =
      'Use Redis Redlock and an idempotency key so workers do not process the same payment twice.';
    const result = evaluateDistributedLockingIdempotencyCoverage(shallow);
    expect(result.passed).toBe(false);
    expect(result.missing.length).toBeGreaterThan(0);
  });

  it('passes a technically complete fake answer for the regression question', async () => {
    const engine = new FakeAnswerEngine();
    const answer = await engine.generate({
      requestId: '00000000-0000-4000-8000-000000000031',
      questionId: '00000000-0000-4000-8000-000000000032',
      questionText: DISTRIBUTED_LOCKING_IDEMPOTENCY_QUESTION,
      triggerType: 'question',
      conversationMode: 'interview',
      responseStyle: 'concise',
      outputLanguage: 'en',
      segments: [
        {
          segmentId: 's1',
          text: DISTRIBUTED_LOCKING_IDEMPOTENCY_QUESTION,
          finalizedAtMs: 1,
        },
      ],
    });

    const coverage = evaluateDistributedLockingIdempotencyCoverage(answer.answerText);
    expect(coverage.passed).toBe(true);
    expect(coverage.hit).toEqual(
      expect.arrayContaining([
        'operation_identity',
        'atomic_coordination',
        'durable_state',
        'lock_expiry_stale_worker',
        'ownership_or_fencing',
        'provider_idempotency',
        'crash_recovery_retries',
        'guarantee_limits',
      ]),
    );
    expect(looksTooShallowForComplex(answer.answerText)).toBe(false);
    expect(answer.answerText).toMatch(
      /does not mean a Redis distributed lock by itself guarantees exactly-once/i,
    );
  });

  it('keeps simple factual answers concise', async () => {
    const engine = new FakeAnswerEngine();
    const answer = await engine.generate({
      requestId: '00000000-0000-4000-8000-000000000033',
      questionId: '00000000-0000-4000-8000-000000000034',
      questionText: 'What does HTTP stand for?',
      triggerType: 'question',
      conversationMode: 'general',
      responseStyle: 'concise',
      outputLanguage: 'en',
      segments: [{ segmentId: 's1', text: 'What does HTTP stand for?', finalizedAtMs: 1 }],
    });
    expect(looksExcessivelyLongForSimple(answer.answerText)).toBe(false);
  });
});

describe('buildAnswerInput complex completeness', () => {
  it('embeds multi-part coverage guidance for the locking question', () => {
    const input = buildAnswerInput({
      requestId: '00000000-0000-4000-8000-000000000035',
      questionId: '00000000-0000-4000-8000-000000000036',
      questionText: DISTRIBUTED_LOCKING_IDEMPOTENCY_QUESTION,
      triggerType: 'question',
      conversationMode: 'interview',
      responseStyle: 'concise',
      outputLanguage: 'en',
      segments: [
        {
          segmentId: 's1',
          text: DISTRIBUTED_LOCKING_IDEMPOTENCY_QUESTION,
          finalizedAtMs: 1,
        },
      ],
    });
    expect(input).toContain(DISTRIBUTED_LOCKING_IDEMPOTENCY_QUESTION);
    expect(input).toMatch(/Answer depth tier: complex/);
    expect(input).toMatch(/durable operation state/i);
    expect(input).toMatch(/exactly-once/i);
    expect(input).toMatch(/do not sacrifice correctness/i);
  });
});
