import { describe, expect, it } from 'vitest';

import { buildAnswerInput } from './prompt.js';
import {
  buildTechnicalInterviewGuidance,
  classifyTechnicalQuestionShape,
  inferTechnicalInterviewLevel,
  isTechnicalQuestion,
} from './technical-interview-policy.js';

const BASE_REQUEST = {
  questionId: '00000000-0000-4000-8000-000000000001',
  requestId: '00000000-0000-4000-8000-000000000002',
  triggerType: 'question' as const,
  responseStyle: 'balanced' as const,
  outputLanguage: 'same' as const,
  segments: [
    {
      segmentId: 's1',
      text: 'What is the difference between a process and a thread?',
      language: 'en',
      finalizedAtMs: 1,
    },
  ],
};

describe('technical interview policy (M21)', () => {
  it('recognizes conceptual technical prompts and shapes', () => {
    expect(isTechnicalQuestion('What is the difference between a process and a thread?')).toBe(
      true,
    );
    expect(
      classifyTechnicalQuestionShape('What is the difference between a process and a thread?'),
    ).toBe('comparison');
    expect(classifyTechnicalQuestionShape('Explain how garbage collection works.')).toBe(
      'mechanism',
    );
    expect(classifyTechnicalQuestionShape('Explain database indexing and its trade-offs.')).toBe(
      'tradeoff',
    );
    expect(
      classifyTechnicalQuestionShape(
        'What happens when a client sends an HTTP request to a server?',
      ),
    ).toBe('process');
    expect(classifyTechnicalQuestionShape('What is caching?')).toBe('definition');
  });

  it('does not treat pure behavioral prompts as technical concept questions', () => {
    expect(isTechnicalQuestion('Tell me about a time you handled a conflict at work.')).toBe(false);
  });

  it('applies technical policy only in technical_interview mode', () => {
    const technical = buildAnswerInput({
      ...BASE_REQUEST,
      conversationMode: 'technical_interview',
      questionText: 'What is the difference between a process and a thread?',
    });
    expect(technical).toMatch(/Technical interview policy/i);
    expect(technical).toMatch(/Lead with a direct answer/i);
    expect(technical).toMatch(/comparison/i);
    expect(technical).not.toMatch(/Behavioral interview policy/i);
    expect(technical).not.toMatch(/\bSTAR\b/);

    const behavioral = buildAnswerInput({
      ...BASE_REQUEST,
      conversationMode: 'behavioral_interview',
      questionText: 'Tell me about a time you handled a conflict at work.',
      segments: [
        {
          segmentId: 's1',
          text: 'Tell me about a time you handled a conflict at work.',
          language: 'en',
          finalizedAtMs: 1,
        },
      ],
    });
    expect(behavioral).toMatch(/Behavioral interview policy/i);
    expect(behavioral).not.toMatch(/Technical interview policy/i);

    const general = buildAnswerInput({
      ...BASE_REQUEST,
      conversationMode: 'general',
      questionText: 'What is the difference between a process and a thread?',
    });
    expect(general).not.toMatch(/Technical interview policy/i);
  });

  it('keeps multi-part technical questions intact and raises simple depth to explanatory', () => {
    const question =
      'What is the difference between authentication and authorization, and why does the distinction matter?';
    const input = buildAnswerInput({
      ...BASE_REQUEST,
      conversationMode: 'technical_interview',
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
    expect(input).toMatch(/every substantive clause/i);
    expect(input).toMatch(/Answer depth tier: explanatory/);
  });

  it('does not invent personal experience for mixed personal/technical prompts', () => {
    const guidance = buildTechnicalInterviewGuidance({
      questionText: 'Have you ever built a caching layer, and what problems can caching introduce?',
    });
    expect(guidance).toMatch(/Never invent the user’s personal projects/i);
    expect(guidance).toMatch(/experience-independent|authorized profile facts/i);
    expect(guidance).not.toMatch(/STAR flow/);
  });

  it('handles pure behavioral questions without STAR when technical mode is active', () => {
    const input = buildAnswerInput({
      ...BASE_REQUEST,
      conversationMode: 'technical_interview',
      questionText: 'Tell me about a time you disagreed with a teammate.',
      segments: [
        {
          segmentId: 's1',
          text: 'Tell me about a time you disagreed with a teammate.',
          language: 'en',
          finalizedAtMs: 1,
        },
      ],
    });
    expect(input).toMatch(/Technical interview policy/i);
    expect(input).toMatch(/Do NOT invent employers/i);
    expect(input).toMatch(/Do NOT apply Behavioral STAR/i);
    expect(input).not.toMatch(/Situation → Task → Action → Result/);
  });

  it('infers seniority calibration only from profile context lines', () => {
    expect(inferTechnicalInterviewLevel(null)).toBe('unspecified');
    expect(
      inferTechnicalInterviewLevel({
        lines: ['Current role (user-provided): Senior Engineer'],
      }),
    ).toBe('senior');
    expect(
      inferTechnicalInterviewLevel({
        lines: ['Current role (user-provided): Staff Engineer'],
      }),
    ).toBe('staff');
    const withLevel = buildTechnicalInterviewGuidance({
      questionText: 'Explain synchronous versus asynchronous programming.',
      profileContext: {
        lines: ['Current role (user-provided): Junior Developer'],
      },
    });
    expect(withLevel).toMatch(/junior/i);
    expect(withLevel).toMatch(/Do not invent junior-level limitations/i);
  });

  it('preserves response-style guidance alongside technical policy', () => {
    const concise = buildAnswerInput({
      ...BASE_REQUEST,
      conversationMode: 'technical_interview',
      responseStyle: 'concise',
      questionText: 'What is caching, and what problems can it introduce?',
    });
    expect(concise).toMatch(/Style: concise|direct answer first/i);
    expect(concise).toMatch(/Technical interview policy/i);
    expect(concise).toMatch(/Never invent APIs, benchmark numbers/i);
  });

  it('does not force a technical deep-dive for clearly non-technical prompts', () => {
    const input = buildAnswerInput({
      ...BASE_REQUEST,
      conversationMode: 'technical_interview',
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
    expect(input).not.toMatch(/Technical interview policy \(M21\)/);
    expect(input).toMatch(/not a conceptual technical prompt/i);
  });
});
