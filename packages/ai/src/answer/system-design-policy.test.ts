import { describe, expect, it } from 'vitest';

import { buildAnswerInput } from './prompt.js';
import {
  buildSystemDesignGuidance,
  classifySystemDesignShape,
  isSystemDesignQuestion,
} from './system-design-policy.js';

const BASE_REQUEST = {
  questionId: '00000000-0000-4000-8000-000000000001',
  requestId: '00000000-0000-4000-8000-000000000002',
  triggerType: 'question' as const,
  responseStyle: 'balanced' as const,
  outputLanguage: 'same' as const,
  segments: [
    {
      segmentId: 's1',
      text: 'Design a URL shortener.',
      language: 'en',
      finalizedAtMs: 1,
    },
  ],
};

describe('system design policy (M22)', () => {
  it('recognizes design prompts and shapes', () => {
    expect(isSystemDesignQuestion('Design a URL shortener.')).toBe(true);
    expect(classifySystemDesignShape('Design a URL shortener.')).toBe('open_design');
    expect(classifySystemDesignShape('Design a rate limiter.')).toBe('focused_component');
    expect(
      classifySystemDesignShape(
        'Compare architectures for strict availability and consistency requirements.',
      ),
    ).toBe('comparison');
    expect(
      classifySystemDesignShape('Estimate average and peak QPS for 10 million requests per day.'),
    ).toBe('capacity');
    expect(
      classifySystemDesignShape(
        'How would you improve this architecture under a write bottleneck?',
      ),
    ).toBe('improvement');
  });

  it('does not treat pure behavioral or unrelated trivia as system design', () => {
    expect(isSystemDesignQuestion('Tell me about a time you handled a conflict at work.')).toBe(
      false,
    );
    expect(isSystemDesignQuestion('What is the capital of France?')).toBe(false);
  });

  it('applies system design policy only in system_design mode and isolates other modes', () => {
    const design = buildAnswerInput({
      ...BASE_REQUEST,
      conversationMode: 'system_design',
      questionText: 'Design a URL shortener.',
    });
    expect(design).toMatch(/System design policy/i);
    expect(design).toMatch(/coherent architecture/i);
    expect(design).toMatch(/ASCII/i);
    expect(design).toMatch(/Capacity estimates/i);
    expect(design).toMatch(/Answer depth tier: complex/);
    expect(design).not.toMatch(/Behavioral interview policy/i);
    expect(design).not.toMatch(/Technical interview policy/i);
    expect(design).not.toMatch(/\bSTAR\b/);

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
    expect(technical).not.toMatch(/System design policy/i);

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
    expect(behavioral).not.toMatch(/System design policy/i);
  });

  it('covers URL shortener, rate limiter, messaging, capacity, and trade-off scenarios in guidance', () => {
    const shortener = buildSystemDesignGuidance({
      questionText: 'Design a URL shortener.',
    });
    expect(shortener).toMatch(/request\/data flows/i);
    expect(shortener).toMatch(/trade-offs/i);
    expect(shortener).toMatch(/Never invent/i);

    const rateLimiter = buildSystemDesignGuidance({
      questionText: 'Design a rate limiter.',
    });
    expect(rateLimiter).toMatch(/focused component/i);
    expect(rateLimiter).toMatch(/consistency/i);

    const messaging = buildSystemDesignGuidance({
      questionText: 'Design a notification delivery system.',
    });
    expect(messaging).toMatch(/async/i);
    expect(messaging).toMatch(/idempotency/i);

    const capacity = buildSystemDesignGuidance({
      questionText: 'Estimate average and peak QPS for 10 million requests per day.',
    });
    expect(capacity).toMatch(/transparent arithmetic/i);
    expect(capacity).toMatch(/average vs peak/i);
    expect(capacity).toMatch(/never invent traffic figures/i);

    const tradeoff = buildSystemDesignGuidance({
      questionText:
        'Compare architectures for a system with strict availability and consistency requirements.',
    });
    expect(tradeoff).toMatch(/architecture comparison/i);
    expect(tradeoff).toMatch(/justify a preference/i);
  });

  it('preserves multi-part design constraints in the prompt', () => {
    const question =
      'Design a chat messaging application, cover delivery and offline behavior, and estimate capacity for 1 million daily active users.';
    const input = buildAnswerInput({
      ...BASE_REQUEST,
      conversationMode: 'system_design',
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
    expect(input).toMatch(/System design policy/i);
    expect(input).toMatch(/Answer depth tier: complex/);
  });

  it('does not force a full design template for non-design prompts in system_design mode', () => {
    const input = buildAnswerInput({
      ...BASE_REQUEST,
      conversationMode: 'system_design',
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
    expect(input).not.toMatch(/System design policy \(M22\)/);
    expect(input).toMatch(/not an architecture\/design prompt/i);
  });

  it('calibrates seniority from authorized profile lines without inventing experience', () => {
    const guidance = buildSystemDesignGuidance({
      questionText: 'Design a distributed cache.',
      profileContext: {
        lines: ['Current role (user-provided): Staff Engineer'],
      },
    });
    expect(guidance).toMatch(/staff/i);
    expect(guidance).toMatch(/Do not invent production incidents/i);
    expect(guidance).toMatch(/Never invent.*personal experience/i);
  });

  it('keeps response-style guidance meaningful alongside system design policy', () => {
    const concise = buildAnswerInput({
      ...BASE_REQUEST,
      conversationMode: 'system_design',
      responseStyle: 'concise',
      questionText: 'Design a scalable job queue.',
    });
    expect(concise).toMatch(/Style: concise|direct answer first/i);
    expect(concise).toMatch(/System design policy/i);
    expect(concise).toMatch(/Compress less important detail/i);
  });
});
