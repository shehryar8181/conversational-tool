import { describe, expect, it } from 'vitest';

import { buildAnswerInput } from './prompt.js';

describe('client_call mode answer prompt integration', () => {
  it('injects client/business policy for client_call requests', () => {
    const input = buildAnswerInput({
      requestId: '11111111-1111-4111-8111-111111111111',
      questionId: '22222222-2222-4222-8222-222222222222',
      questionText: 'They say our price is too high — how should I respond?',
      triggerType: 'conversation_response',
      conversationMode: 'client_call',
      responseStyle: 'concise',
      outputLanguage: 'en',
      segments: [
        {
          segmentId: 's1',
          text: 'Your quote feels expensive compared with the other vendor.',
          language: 'en',
          finalizedAtMs: 1,
        },
      ],
    });
    expect(input).toMatch(/Client \/ Business Conversation Mode policy \(M35\)/);
    expect(input).toMatch(/Never invent company capabilities, pricing/i);
    expect(input).toMatch(/objection handling/i);
    expect(input).not.toMatch(/Meeting mode policy \(M34\)/);
    expect(input).not.toMatch(/Debugging interview policy/);
  });

  it('warns on unknown pricing without inventing a number', () => {
    const input = buildAnswerInput({
      requestId: '11111111-1111-4111-8111-111111111111',
      questionId: '22222222-2222-4222-8222-222222222222',
      questionText: 'What should I say when they ask how much it costs?',
      triggerType: 'conversation_response',
      conversationMode: 'client_call',
      responseStyle: 'concise',
      outputLanguage: 'en',
      segments: [
        {
          segmentId: 's1',
          text: 'How much will this cost for our team?',
          language: 'en',
          finalizedAtMs: 1,
        },
      ],
    });
    expect(input).toMatch(/pricing\/commercial-sensitive/i);
    expect(input).toMatch(/do not invent one/i);
  });
});
