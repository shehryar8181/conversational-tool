import { describe, expect, it } from 'vitest';

import {
  CLIENT_CLARIFY_REQUIREMENTS_INSTRUCTION,
  CLIENT_FOLLOW_UP_DRAFT_INSTRUCTION,
} from '@project/realtime';

import {
  buildClientBusinessModeGuidance,
  classifyClientBusinessRequestShape,
  isClientPricingSensitiveAsk,
  isClientRequirementsRequest,
} from './client-business-mode-policy.js';

describe('client-business-mode-policy', () => {
  it('classifies core business shapes', () => {
    expect(classifyClientBusinessRequestShape('Help me clarify the client requirements')).toBe(
      'requirements_discovery',
    );
    expect(classifyClientBusinessRequestShape('They say the price is too high')).toBe('objection');
    expect(classifyClientBusinessRequestShape('The customer is unhappy with delivery')).toBe(
      'complaint',
    );
    expect(classifyClientBusinessRequestShape('Draft a follow-up email to the client')).toBe(
      'follow_up',
    );
    expect(classifyClientBusinessRequestShape('Explain this technical limit in simple terms')).toBe(
      'technical_for_client',
    );
    expect(classifyClientBusinessRequestShape('What should I say about our pricing?')).toBe(
      'pricing_unknown',
    );
  });

  it('forbids inventing prices, commitments, and testimonials in guidance', () => {
    const guidance = buildClientBusinessModeGuidance({
      questionText: 'How much does our service cost?',
    });
    expect(guidance).toMatch(/Client \/ Business Conversation Mode policy \(M35\)/);
    expect(guidance).toMatch(/Never invent company capabilities, pricing/i);
    expect(guidance).toMatch(/pricing\/commercial-sensitive/i);
    expect(guidance).toMatch(/not an interview STAR/i);
    expect(isClientPricingSensitiveAsk('How much does it cost?')).toBe(true);
  });

  it('supports requirements discovery without inventing constraints', () => {
    expect(isClientRequirementsRequest('What clarifying questions should I ask about scope?')).toBe(
      true,
    );
    const guidance = buildClientBusinessModeGuidance({
      questionText: 'Help me clarify the client requirements and scope',
    });
    expect(guidance).toMatch(/requirements discovery/i);
    expect(guidance).toMatch(/do not invent budget/i);
  });

  it('keeps complaint handling non-admissive and non-fabricating', () => {
    const guidance = buildClientBusinessModeGuidance({
      questionText: 'The customer filed a complaint about a delay',
    });
    expect(guidance).toMatch(/customer concern/i);
    expect(guidance).toMatch(/no unverified fault admissions/i);
  });

  it('exposes canonical UI instruction strings', () => {
    expect(CLIENT_CLARIFY_REQUIREMENTS_INSTRUCTION).toMatch(/Do not invent budget/i);
    expect(CLIENT_FOLLOW_UP_DRAFT_INSTRUCTION).toMatch(/draft/i);
    expect(CLIENT_FOLLOW_UP_DRAFT_INSTRUCTION).toMatch(/Do not invent prices/i);
  });
});
