import { describe, expect, it } from 'vitest';

import { buildAnswerInput } from './prompt.js';
import {
  buildDebuggingInterviewGuidance,
  classifyDebuggingQuestionShape,
  isDebuggingQuestion,
} from './debugging-interview-policy.js';

const BASE_REQUEST = {
  questionId: '00000000-0000-4000-8000-000000000001',
  requestId: '00000000-0000-4000-8000-000000000002',
  triggerType: 'question' as const,
  responseStyle: 'balanced' as const,
  outputLanguage: 'same' as const,
  segments: [
    {
      segmentId: 's1',
      text: 'Explain an IndexError caused by an off-by-one loop.',
      language: 'en',
      finalizedAtMs: 1,
    },
  ],
};

describe('debugging interview policy (M24)', () => {
  it('recognizes debugging prompts and shapes', () => {
    expect(isDebuggingQuestion('Explain an IndexError caused by an off-by-one loop.')).toBe(true);
    expect(
      classifyDebuggingQuestionShape('Explain an IndexError caused by an off-by-one loop.'),
    ).toBe('diagnose');
    expect(
      classifyDebuggingQuestionShape(
        'Here is a stack trace with TypeError: Cannot read property of undefined — what is wrong?',
      ),
    ).toBe('stack_trace');
    expect(
      classifyDebuggingQuestionShape(
        'This pytest failed: expected 2 but actual was 3. Why is the test failing?',
      ),
    ).toBe('test_failure');
    expect(
      classifyDebuggingQuestionShape('Diagnose a race condition in concurrent async code.'),
    ).toBe('race_async');
    expect(
      classifyDebuggingQuestionShape('Investigate an HTTP 500 error from a backend API.'),
    ).toBe('api_integration');
    expect(
      classifyDebuggingQuestionShape('Why does this SQL query unexpectedly return duplicate rows?'),
    ).toBe('database');
    expect(
      classifyDebuggingQuestionShape('Diagnose a memory leak from unexpectedly growing memory.'),
    ).toBe('performance');
  });

  it('does not force debugging for behavioral, greenfield coding, or pure design prompts', () => {
    expect(isDebuggingQuestion('Tell me about a time you handled a conflict at work.')).toBe(false);
    expect(isDebuggingQuestion('Implement two-sum on LeetCode.')).toBe(false);
    expect(isDebuggingQuestion('Design a URL shortener.')).toBe(false);
    expect(isDebuggingQuestion('What is the capital of France?')).toBe(false);
  });

  it('applies debugging policy only in debugging mode and isolates other modes', () => {
    const debugging = buildAnswerInput({
      ...BASE_REQUEST,
      conversationMode: 'debugging',
      questionText: 'Explain an IndexError caused by an off-by-one loop.',
    });
    expect(debugging).toMatch(/Debugging interview policy/i);
    expect(debugging).toMatch(/evidence/i);
    expect(debugging).toMatch(/minimal fix/i);
    expect(debugging).toMatch(/Never invent test execution/i);
    expect(debugging).not.toMatch(/Coding interview policy/i);
    expect(debugging).not.toMatch(/Behavioral interview policy/i);
    expect(debugging).not.toMatch(/System design policy/i);

    const coding = buildAnswerInput({
      ...BASE_REQUEST,
      conversationMode: 'coding',
      questionText: 'Find two numbers in an array that add up to a target.',
      segments: [
        {
          segmentId: 's1',
          text: 'Find two numbers in an array that add up to a target.',
          language: 'en',
          finalizedAtMs: 1,
        },
      ],
    });
    expect(coding).toMatch(/Coding interview policy/i);
    expect(coding).not.toMatch(/Debugging interview policy/i);
  });

  it('covers representative diagnostic scenario guidance', () => {
    const indexError = buildDebuggingInterviewGuidance({
      questionText: 'Explain an IndexError caused by an off-by-one loop in this code.',
    });
    expect(indexError).toMatch(/root cause/i);
    expect(indexError).toMatch(/never fabricate/i);

    const nullError = buildDebuggingInterviewGuidance({
      questionText: 'Diagnose a TypeError caused by an unexpected null or undefined value.',
    });
    expect(nullError).toMatch(/nullability|null/i);

    const race = buildDebuggingInterviewGuidance({
      questionText: 'Diagnose a race condition in concurrent code with shared state.',
    });
    expect(race).toMatch(/async\/concurrency|race/i);

    const incomplete = buildDebuggingInterviewGuidance({
      questionText: 'Something is broken intermittently but I have no stack trace — diagnose it.',
    });
    expect(incomplete).toMatch(/incomplete evidence|uncertainty|still unknown/i);
  });

  it('preserves multi-part debugging constraints and raises depth', () => {
    const question =
      'This API returns HTTP 500, here is the stack trace, propose a minimal fix, and suggest a regression test.';
    const input = buildAnswerInput({
      ...BASE_REQUEST,
      conversationMode: 'debugging',
      questionText: question,
      segments: [
        {
          segmentId: 's1',
          text: question,
          language: 'en',
          finalizedAtMs: 1,
        },
      ],
    });
    expect(input).toContain(question);
    expect(input).toMatch(/Debugging interview policy/i);
    expect(input).toMatch(/Answer depth tier: explanatory/);
  });

  it('does not force a full debug template for non-debugging prompts in debugging mode', () => {
    const input = buildAnswerInput({
      ...BASE_REQUEST,
      conversationMode: 'debugging',
      questionText: 'What is the capital of France?',
      segments: [
        {
          segmentId: 's1',
          text: 'What is the capital of France?',
          language: 'en',
          finalizedAtMs: 1,
        },
      ],
    });
    expect(input).not.toMatch(/Debugging interview policy \(M24\)/);
    expect(input).toMatch(/not a diagnostic\/debugging prompt/i);
  });

  it('keeps response-style guidance meaningful alongside debugging policy', () => {
    const concise = buildAnswerInput({
      ...BASE_REQUEST,
      conversationMode: 'debugging',
      responseStyle: 'concise',
      questionText: 'Why does this cache return stale data?',
    });
    expect(concise).toMatch(/Style: concise|direct answer first/i);
    expect(concise).toMatch(/Debugging interview policy/i);
  });
});
