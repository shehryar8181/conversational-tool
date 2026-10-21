import { describe, expect, it } from 'vitest';

import { buildAnswerInput } from './prompt.js';
import {
  buildCodingInterviewGuidance,
  classifyCodingQuestionShape,
  detectCodingLanguageHint,
  isCodingQuestion,
  requiresCodingSolutionArtifact,
} from './coding-interview-policy.js';

const LIVE_CODING_TWO_SUM =
  'In a live coding exercise, write a JavaScript function that takes an array of integers and returns the first pair of numbers whose sum equals a given target. Explain your approach, handle edge cases, and achieve O(n) time complexity.';

const BASE_REQUEST = {
  questionId: '00000000-0000-4000-8000-000000000001',
  requestId: '00000000-0000-4000-8000-000000000002',
  triggerType: 'question' as const,
  responseStyle: 'balanced' as const,
  outputLanguage: 'same' as const,
  segments: [
    {
      segmentId: 's1',
      text: 'Find two numbers in an array that add up to a target.',
      language: 'en',
      finalizedAtMs: 1,
    },
  ],
};

describe('coding interview policy (M23)', () => {
  it('recognizes coding prompts, shapes, and language hints', () => {
    expect(isCodingQuestion('Find two numbers in an array that add up to a target.')).toBe(true);
    expect(
      classifyCodingQuestionShape('Find two numbers in an array that add up to a target.'),
    ).toBe('implement');
    expect(
      classifyCodingQuestionShape('What is the time and space complexity of this solution?'),
    ).toBe('complexity');
    expect(classifyCodingQuestionShape('Optimize this solution to make it faster.')).toBe(
      'optimize',
    );
    expect(classifyCodingQuestionShape('Code only: reverse a linked list.')).toBe('code_only');
    expect(detectCodingLanguageHint('Implement two-sum in Python.')).toBe('python');
    expect(detectCodingLanguageHint('Write the solution in TypeScript.')).toBe('typescript');
  });

  it('does not force coding for behavioral, trivia, or pure system-design prompts', () => {
    expect(isCodingQuestion('Tell me about a time you handled a conflict at work.')).toBe(false);
    expect(isCodingQuestion('What is the capital of France?')).toBe(false);
    expect(isCodingQuestion('Design a URL shortener.')).toBe(false);
  });

  it('applies coding policy in coding mode and isolates unrelated modes', () => {
    const coding = buildAnswerInput({
      ...BASE_REQUEST,
      conversationMode: 'coding',
      questionText: 'Find two numbers in an array that add up to a target.',
    });
    expect(coding).toMatch(/Coding interview policy/i);
    expect(coding).toMatch(/defensible solution/i);
    expect(coding).toMatch(/fenced block/i);
    expect(coding).toMatch(/Never claim code was compiled/i);
    expect(coding).not.toMatch(/Behavioral interview policy/i);
    expect(coding).not.toMatch(/System design policy/i);
    expect(coding).not.toMatch(/Technical interview policy/i);

    const technical = buildAnswerInput({
      ...BASE_REQUEST,
      conversationMode: 'technical_interview',
      questionText: 'What is the difference between a process and a thread?',
      segments: [
        {
          segmentId: 's1',
          text: 'What is the difference between a process and a thread?',
          language: 'en',
          finalizedAtMs: 1,
        },
      ],
    });
    expect(technical).toMatch(/Technical interview policy/i);
    expect(technical).not.toMatch(/Coding interview policy/i);

    const design = buildAnswerInput({
      ...BASE_REQUEST,
      conversationMode: 'system_design',
      questionText: 'Design a URL shortener.',
      segments: [
        {
          segmentId: 's1',
          text: 'Design a URL shortener.',
          language: 'en',
          finalizedAtMs: 1,
        },
      ],
    });
    expect(design).toMatch(/System design policy/i);
    expect(design).not.toMatch(/Coding interview policy/i);
  });

  it('injects coding policy for explicit live-coding asks outside coding mode', () => {
    expect(requiresCodingSolutionArtifact(LIVE_CODING_TWO_SUM)).toBe(true);
    expect(classifyCodingQuestionShape(LIVE_CODING_TWO_SUM)).toBe('implement');
    expect(detectCodingLanguageHint(LIVE_CODING_TWO_SUM)).toBe('javascript');

    const guidance = buildCodingInterviewGuidance({ questionText: LIVE_CODING_TWO_SUM });
    expect(guidance).toMatch(/MUST produce complete/i);
    expect(guidance).toMatch(/REQUIRED artifact/i);
    expect(guidance).toMatch(/javascript/i);

    const technicalLiveCoding = buildAnswerInput({
      ...BASE_REQUEST,
      conversationMode: 'technical_interview',
      questionText: LIVE_CODING_TWO_SUM,
      segments: [
        {
          segmentId: 's1',
          text: LIVE_CODING_TWO_SUM,
          language: 'en',
          finalizedAtMs: 1,
        },
      ],
    });
    expect(technicalLiveCoding).toMatch(/Coding interview policy/i);
    expect(technicalLiveCoding).toMatch(/MUST produce complete/i);
    expect(technicalLiveCoding).toMatch(/Mode: coding/i);
    expect(technicalLiveCoding).not.toMatch(/Technical interview policy/i);
    expect(technicalLiveCoding).not.toMatch(/do not start a full coding-solution workflow/i);
  });

  it('covers representative array, string, list, graph/DP, optimize, and complexity scenarios', () => {
    const array = buildCodingInterviewGuidance({
      questionText: 'Find two numbers in an array that add up to a target.',
    });
    expect(array).toMatch(/implementation/i);
    expect(array).toMatch(/Big-O/i);

    const string = buildCodingInterviewGuidance({
      questionText: 'Find the longest substring without repeating characters.',
    });
    expect(string).toMatch(/edge cases/i);

    const list = buildCodingInterviewGuidance({
      questionText: 'Reverse a linked list.',
    });
    expect(list).toMatch(/complete, coherent runnable code/i);

    const graph = buildCodingInterviewGuidance({
      questionText: 'Find the shortest path in an unweighted graph using BFS.',
    });
    expect(graph).toMatch(/established correct algorithm/i);

    const optimize = buildCodingInterviewGuidance({
      questionText: 'Optimize this two-sum solution to make it faster.',
    });
    expect(optimize).toMatch(/optimization follow-up/i);

    const complexity = buildCodingInterviewGuidance({
      questionText: 'What is the time and space complexity of this solution?',
    });
    expect(complexity).toMatch(/complexity-only/i);
  });

  it('preserves multi-part coding constraints and raises depth for implementations', () => {
    const question =
      'Implement a function that returns the first non-repeating character in a string, handle empty input, and state the time and space complexity.';
    const input = buildAnswerInput({
      ...BASE_REQUEST,
      conversationMode: 'coding',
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
    expect(input).toMatch(/Coding interview policy/i);
    expect(input).toMatch(/Answer depth tier: explanatory/);
  });

  it('honors an explicit language requirement in guidance', () => {
    const guidance = buildCodingInterviewGuidance({
      questionText: 'Implement merge overlapping intervals in Java.',
    });
    expect(guidance).toMatch(/indicates java/i);
    expect(detectCodingLanguageHint('Implement merge overlapping intervals in Java.')).toBe('java');
  });

  it('does not force a full coding workflow for non-coding prompts in coding mode', () => {
    const input = buildAnswerInput({
      ...BASE_REQUEST,
      conversationMode: 'coding',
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
    expect(input).not.toMatch(/Coding interview policy \(M23\)/);
    expect(input).toMatch(/not a coding\/algorithm prompt/i);
  });

  it('keeps response-style guidance meaningful alongside coding policy', () => {
    const concise = buildAnswerInput({
      ...BASE_REQUEST,
      conversationMode: 'coding',
      responseStyle: 'concise',
      questionText: 'Determine whether a string is a palindrome.',
    });
    expect(concise).toMatch(/Style: concise|direct answer first/i);
    expect(concise).toMatch(/Coding interview policy/i);
  });
});
