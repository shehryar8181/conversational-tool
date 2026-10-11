import { describe, expect, it } from 'vitest';

import {
  buildAnswerDepthGuidance,
  classifyAnswerDepth,
  resolveAnswerOutputTokens,
} from './answer-depth-policy.js';

describe('classifyAnswerDepth', () => {
  it('treats short factual questions as simple', () => {
    expect(classifyAnswerDepth('What does HTTP stand for?')).toBe('simple');
  });

  it('treats distributed-systems questions as complex', () => {
    const question =
      'How would you design distributed locking with Redis for payment retries, including idempotency keys, and what happens if one payment times out?';
    expect(classifyAnswerDepth(question)).toBe('complex');
  });

  it('treats how/why practical questions as explanatory', () => {
    expect(classifyAnswerDepth('How do browser cookies work for session auth?')).toBe(
      'explanatory',
    );
  });
});

describe('resolveAnswerOutputTokens', () => {
  it('keeps simple answers below the configured ceiling', () => {
    const tokens = resolveAnswerOutputTokens('simple', 'concise', 900);
    expect(tokens).toBeLessThan(900);
    expect(tokens).toBeGreaterThanOrEqual(120);
  });

  it('allows complex answers to use the full configured budget', () => {
    expect(resolveAnswerOutputTokens('complex', 'balanced', 900)).toBe(900);
  });
});

describe('buildAnswerDepthGuidance', () => {
  it('requires complex answers to cover trade-offs and failure handling', () => {
    const guidance = buildAnswerDepthGuidance('complex', 'concise');
    expect(guidance).toMatch(/trade-off/i);
    expect(guidance).toMatch(/failure/i);
    expect(guidance).toMatch(/exactly-once/i);
  });
});
