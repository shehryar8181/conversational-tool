import { describe, expect, it } from 'vitest';

import { DISTRIBUTED_LOCKING_IDEMPOTENCY_QUESTION } from './answer-completeness-eval.js';
import {
  buildAnswerDepthGuidance,
  classifyAnswerDepth,
  extractSubstantiveParts,
  planAnswerGeneration,
  resolveAnswerOutputTokens,
} from './answer-depth-policy.js';

describe('classifyAnswerDepth', () => {
  it('treats short factual questions as simple', () => {
    expect(classifyAnswerDepth('What does HTTP stand for?')).toBe('simple');
  });

  it('treats distributed-systems questions as complex', () => {
    expect(classifyAnswerDepth(DISTRIBUTED_LOCKING_IDEMPOTENCY_QUESTION)).toBe('complex');
  });

  it('treats how/why practical questions as explanatory', () => {
    expect(classifyAnswerDepth('How do browser cookies work for session auth?')).toBe(
      'explanatory',
    );
  });
});

describe('extractSubstantiveParts', () => {
  it('preserves multiple clauses of a multi-part architecture question', () => {
    const parts = extractSubstantiveParts(DISTRIBUTED_LOCKING_IDEMPOTENCY_QUESTION);
    expect(parts.length).toBeGreaterThanOrEqual(2);
    const joined = parts.join(' ');
    expect(joined).toMatch(/locking|idempotency/i);
    expect(joined).toMatch(/lock expiry|stale|guarantee/i);
  });
});

describe('resolveAnswerOutputTokens', () => {
  it('keeps simple answers below the configured ceiling', () => {
    const tokens = resolveAnswerOutputTokens('simple', 'concise', 1_200);
    expect(tokens).toBeLessThan(1_200);
    expect(tokens).toBeGreaterThanOrEqual(120);
  });

  it('gives complex answers the full configured budget even in concise style', () => {
    expect(resolveAnswerOutputTokens('complex', 'concise', 1_200)).toBe(1_200);
    expect(resolveAnswerOutputTokens('complex', 'balanced', 900)).toBe(900);
  });
});

describe('buildAnswerDepthGuidance', () => {
  it('requires complex answers to cover coordination, durable state, and guarantee limits', () => {
    const guidance = buildAnswerDepthGuidance(
      'complex',
      'concise',
      DISTRIBUTED_LOCKING_IDEMPOTENCY_QUESTION,
    );
    expect(guidance).toMatch(/durable operation state/i);
    expect(guidance).toMatch(/fencing|ownership/i);
    expect(guidance).toMatch(/exactly-once/i);
    expect(guidance).toMatch(/Substantive parts to cover/i);
  });
});

describe('planAnswerGeneration', () => {
  it('plans complex depth and full token budget without a second model call', () => {
    const plan = planAnswerGeneration({
      questionText: DISTRIBUTED_LOCKING_IDEMPOTENCY_QUESTION,
      triggerType: 'question',
      responseStyle: 'concise',
      configuredMaxOutputTokens: 1_200,
    });
    expect(plan.depth).toBe('complex');
    expect(plan.maxOutputTokens).toBe(1_200);
    expect(plan.substantivePartCount).toBeGreaterThanOrEqual(2);
  });
});
