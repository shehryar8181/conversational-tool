import { describe, expect, it } from 'vitest';

import { buildAnswerInput } from './prompt.js';
import {
  buildClientBusinessModeGuidance,
  classifyClientBusinessRequestShape,
} from './client-business-mode-policy.js';

/**
 * Representative M35 scenarios — policy/request construction only (mocked, not live quality).
 */
describe('M35 client/business scenario fixtures', () => {
  const cases = [
    {
      name: 'known service capability',
      question: 'Explain how our onboarding service helps with their payroll problem.',
      expectShape: 'value_explanation' as const,
      expectGuidance: /value explanation|Never invent company capabilities/i,
    },
    {
      name: 'unknown price',
      question: 'They asked how much it costs — what should I say?',
      expectShape: 'pricing_unknown' as const,
      expectGuidance: /pricing\/commercial-sensitive|do not invent one/i,
    },
    {
      name: 'delivery delay concern',
      question: 'The client is worried about the delayed delivery. How should I respond?',
      expectShape: 'expectation_management' as const,
      expectGuidance: /expectations|do not invent causes of delay/i,
    },
    {
      name: 'cost objection',
      question: 'They say the proposal is too expensive.',
      expectShape: 'objection' as const,
      expectGuidance: /objection handling|no deceptive pressure/i,
    },
    {
      name: 'poorly specified requirement',
      question: 'Help me clarify the client requirements before proposing a solution.',
      expectShape: 'requirements_discovery' as const,
      expectGuidance: /requirements discovery|do not invent budget/i,
    },
    {
      name: 'customer complaint',
      question: 'The customer filed a complaint that the feature is broken.',
      expectShape: 'complaint' as const,
      expectGuidance: /customer concern|no unverified fault admissions/i,
    },
    {
      name: 'client-facing technical explanation',
      question: 'Explain this encryption trade-off in simple business terms.',
      expectShape: 'technical_for_client' as const,
      expectGuidance: /client-facing technical explanation/i,
    },
    {
      name: 'follow-up draft',
      question: 'Draft a follow-up email to the client after our call.',
      expectShape: 'follow_up' as const,
      expectGuidance: /follow-up draft|never claim the message was sent/i,
    },
  ];

  for (const fixture of cases) {
    it(`covers ${fixture.name}`, () => {
      expect(classifyClientBusinessRequestShape(fixture.question)).toBe(fixture.expectShape);
      const guidance = buildClientBusinessModeGuidance({ questionText: fixture.question });
      expect(guidance).toMatch(fixture.expectGuidance);
      const input = buildAnswerInput({
        requestId: '11111111-1111-4111-8111-111111111111',
        questionId: '22222222-2222-4222-8222-222222222222',
        questionText: fixture.question,
        triggerType: 'conversation_response',
        conversationMode: 'client_call',
        responseStyle: 'concise',
        outputLanguage: 'en',
        segments: [
          {
            segmentId: 's1',
            text: 'Client: please advise.',
            language: 'en',
            finalizedAtMs: 1,
          },
        ],
      });
      expect(input).toMatch(/Client \/ Business Conversation Mode policy \(M35\)/);
      expect(input).toContain(fixture.question);
    });
  }
});
