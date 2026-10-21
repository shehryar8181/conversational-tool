import { describe, expect, it } from 'vitest';

import {
  isUnrelatedNewQuestion,
  LOGICAL_QUESTION_MAX_CHARS,
  resolveSourceQuestionText,
  selectAssistanceContextSegments,
} from './logical-question.js';

describe('resolveSourceQuestionText', () => {
  it('reconstructs a long question split across multiple finalized segments', () => {
    const resolved = resolveSourceQuestionText({
      detectedQuestionText: 'and what happens if one payment times out?',
      currentTurnSegmentIds: ['a', 'b', 'c'],
      segments: [
        {
          segmentId: 'a',
          text: 'How would you design distributed locking with Redis for payment retries,',
        },
        {
          segmentId: 'b',
          text: 'including idempotency keys and exactly-once style guarantees,',
        },
        {
          segmentId: 'c',
          text: 'and what happens if one payment times out?',
        },
      ],
    });

    expect(resolved.overLimit).toBe(false);
    expect(resolved.usedAssembledTurn).toBe(true);
    expect(resolved.questionText).toContain('How would you design distributed locking');
    expect(resolved.questionText).toContain('idempotency keys');
    expect(resolved.questionText).toContain('one payment times out');
  });

  it('does not append an unrelated following question to the prior turn', () => {
    const resolved = resolveSourceQuestionText({
      detectedQuestionText: 'What is HTTP?',
      currentTurnSegmentIds: ['q2'],
      segments: [
        { segmentId: 'q1', text: 'How would you design distributed locking?' },
        { segmentId: 'q2', text: 'What is HTTP?' },
      ],
    });

    expect(resolved.questionText).toBe('What is HTTP?');
    expect(resolved.questionText).not.toContain('distributed locking');
  });

  it('reports over-limit without returning a silently truncated suffix', () => {
    const longPrefix = 'word '.repeat(400).trim();
    const resolved = resolveSourceQuestionText({
      detectedQuestionText: 'suffix only?',
      currentTurnSegmentIds: ['a', 'b'],
      segments: [
        { segmentId: 'a', text: longPrefix },
        { segmentId: 'b', text: 'suffix only?' },
      ],
      maxChars: 100,
    });

    expect(resolved.overLimit).toBe(true);
    expect(resolved.questionText).toBe('');
    expect(resolved.questionCharCount).toBeGreaterThan(100);
    expect(resolved.questionCharCount).toBeLessThanOrEqual(LOGICAL_QUESTION_MAX_CHARS + 5000);
  });
});

describe('isUnrelatedNewQuestion', () => {
  it('splits a finished question from a later unrelated question', () => {
    expect(
      isUnrelatedNewQuestion(
        'How do you identify a memory leak in production, protect users from downtime, and deploy a fix?',
        'How would you design a distributed payment processing system that handles provider timeouts, prevents duplicate charges, and keeps order and payment statuses consistent when webhooks arrive late or out of order?',
      ),
    ).toBe(true);
  });

  it('keeps a continuation on the same turn', () => {
    expect(
      isUnrelatedNewQuestion(
        'How would you design distributed locking with Redis for payment retries,',
        'and what happens if one payment times out?',
      ),
    ).toBe(false);
  });
});

describe('selectAssistanceContextSegments', () => {
  it('reduces older context before discarding current-turn segments', () => {
    const selected = selectAssistanceContextSegments(
      [
        { segmentId: 'old-1', text: 'Earlier topic one.' },
        { segmentId: 'old-2', text: 'Earlier topic two.' },
        { segmentId: 't1', text: 'Design a queue for payments.' },
        { segmentId: 't2', text: 'How do you handle retries?' },
      ],
      ['t1', 't2'],
      3,
    );

    expect(selected.map((segment) => segment.segmentId)).toEqual(['old-2', 't1', 't2']);
  });
});
