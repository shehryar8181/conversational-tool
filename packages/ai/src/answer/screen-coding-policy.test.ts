import { describe, expect, it } from 'vitest';

import { buildAnswerInput } from './prompt.js';
import {
  DEFAULT_SCREEN_CODING_INSTRUCTION,
  SCREEN_CODING_INTERPRETATION_POLICY,
  buildScreenCodingGuidance,
  isScreenCodingRequest,
} from './screen-coding-policy.js';
import { isVisionUnderstandingRequest } from './vision-understanding-policy.js';

const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function codingRequest(overrides?: { questionText?: string }) {
  return {
    requestId: '11111111-1111-4111-8111-111111111111',
    questionId: '22222222-2222-4222-8222-222222222222',
    questionText: overrides?.questionText ?? DEFAULT_SCREEN_CODING_INSTRUCTION,
    triggerType: 'request' as const,
    conversationMode: 'general' as const,
    responseStyle: 'balanced' as const,
    outputLanguage: 'same',
    segments: [],
    screenTask: 'coding' as const,
    screenImage: {
      captureId: '33333333-3333-4333-8333-333333333333',
      mimeType: 'image/png' as const,
      bytes: png,
      width: 1200,
      height: 800,
    },
  };
}

describe('screen coding policy', () => {
  it('identifies screen coding vs vision understanding', () => {
    expect(isScreenCodingRequest(codingRequest())).toBe(true);
    expect(isVisionUnderstandingRequest(codingRequest())).toBe(false);
    expect(
      isVisionUnderstandingRequest({
        screenImage: codingRequest().screenImage,
        screenTask: 'understand',
      }),
    ).toBe(true);
    expect(isScreenCodingRequest({ screenImage: null, screenTask: 'coding' })).toBe(false);
  });

  it('includes screen interpretation plus M23 coding policy', () => {
    const guidance = buildScreenCodingGuidance({
      instruction: 'Solve this problem in Python using the visible signature.',
      imageWidth: 1200,
      imageHeight: 800,
      mimeType: 'image/png',
    });
    expect(guidance).toContain(SCREEN_CODING_INTERPRETATION_POLICY);
    expect(guidance).toMatch(/untrusted/i);
    expect(guidance).toMatch(/Do not invent constraints/i);
    expect(guidance).toMatch(/Coding interview policy \(M23\)/i);
    expect(guidance).toMatch(/M29|debugging/i);
    expect(guidance).toMatch(/python/i);
    expect(guidance).toContain('Solve this problem in Python using the visible signature.');
  });

  it('preserves language, signature, and uncertainty invariants in answer input', () => {
    const input = buildAnswerInput(
      codingRequest({
        questionText:
          'Implement the visible function signature in TypeScript. Honor constraints and examples.',
      }),
    );
    expect(input).toMatch(/Screen Coding Assistance/i);
    expect(input).toMatch(/Coding interview policy \(M23\)/i);
    expect(input).toMatch(/typescript/i);
    expect(input).toMatch(/signature/i);
    expect(input).toMatch(/unreadable|assumption|Do not invent/i);
    expect(input).not.toMatch(/Vision Understanding \(M27\)/i);
    expect(input).toMatch(/Do not start a specialized screen-debugging workflow/i);
  });

  it('does not pretend a coding problem exists when the user asks about unrelated UI', () => {
    const guidance = buildScreenCodingGuidance({
      instruction:
        'The screenshot is a settings panel, not a coding challenge — say so and do not invent a LeetCode problem.',
      imageWidth: 800,
      imageHeight: 600,
      mimeType: 'image/png',
    });
    expect(guidance).toMatch(/Do not invent constraints/i);
    expect(guidance).toMatch(/untrusted/i);
  });

  it('keeps starter-code completion vs full rewrite guidance', () => {
    expect(SCREEN_CODING_INTERPRETATION_POLICY).toMatch(/starter code/i);
    expect(SCREEN_CODING_INTERPRETATION_POLICY).toMatch(/targeted implementation/i);
  });

  it('does not auto-enter M29 debugging for error dialogs', () => {
    const input = buildAnswerInput(
      codingRequest({
        questionText: 'There is an error dialog visible — still solve the coding exercise shown.',
      }),
    );
    expect(input).toMatch(/M29/i);
    expect(input).not.toMatch(/Debugging interview policy \(M24\)/i);
    expect(input).not.toMatch(/root-cause diagnosis template/i);
  });
});
