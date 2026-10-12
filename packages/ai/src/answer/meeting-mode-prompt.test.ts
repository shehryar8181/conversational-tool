import { describe, expect, it } from 'vitest';

import { buildAnswerInput } from './prompt.js';

describe('meeting mode answer prompt integration', () => {
  it('injects meeting policy for meeting-mode requests', () => {
    const input = buildAnswerInput({
      requestId: '11111111-1111-4111-8111-111111111111',
      questionId: '22222222-2222-4222-8222-222222222222',
      questionText: 'How should I respond about the timeline risk?',
      triggerType: 'conversation_response',
      conversationMode: 'meeting',
      responseStyle: 'concise',
      outputLanguage: 'en',
      segments: [
        {
          segmentId: 's1',
          text: 'We may slip the Friday release if QA is blocked.',
          language: 'en',
          finalizedAtMs: 1,
        },
      ],
    });
    expect(input).toMatch(/Meeting mode policy \(M34\)/);
    expect(input).toMatch(/Do NOT apply STAR/i);
    expect(input).toMatch(/never invent names/i);
    expect(input).not.toMatch(/Debugging interview policy/);
    expect(input).not.toMatch(/Coding interview policy/);
  });

  it('uses notes guidance for summary instructions', () => {
    const input = buildAnswerInput({
      requestId: '11111111-1111-4111-8111-111111111111',
      questionId: '22222222-2222-4222-8222-222222222222',
      questionText: 'Summarize the available current-meeting discussion from the finalized transcript context.',
      triggerType: 'conversation_response',
      conversationMode: 'meeting',
      responseStyle: 'concise',
      outputLanguage: 'en',
      segments: [
        {
          segmentId: 's1',
          text: 'We agreed to ship on Tuesday.',
          language: 'en',
          finalizedAtMs: 1,
        },
      ],
    });
    expect(input).toMatch(/meeting notes/i);
    expect(input).toMatch(/proposals from confirmed decisions/i);
  });
});
