import { describe, expect, it } from 'vitest';

import { buildAnswerInput } from './prompt.js';
import {
  DEFAULT_VISION_UNDERSTANDING_INSTRUCTION,
  VISION_UNDERSTANDING_POLICY,
  buildVisionUnderstandingGuidance,
  isVisionUnderstandingRequest,
} from './vision-understanding-policy.js';

function visionRequest(overrides?: { questionText?: string }) {
  return {
    requestId: '11111111-1111-4111-8111-111111111111',
    questionId: '22222222-2222-4222-8222-222222222222',
    questionText: overrides?.questionText ?? DEFAULT_VISION_UNDERSTANDING_INSTRUCTION,
    triggerType: 'request' as const,
    conversationMode: 'coding' as const,
    responseStyle: 'balanced' as const,
    outputLanguage: 'same',
    segments: [],
    screenImage: {
      captureId: '33333333-3333-4333-8333-333333333333',
      mimeType: 'image/png' as const,
      bytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      width: 800,
      height: 600,
    },
  };
}

describe('vision understanding policy', () => {
  it('identifies vision requests by capture image unless screenTask is coding or debugging', () => {
    expect(isVisionUnderstandingRequest(visionRequest())).toBe(true);
    expect(isVisionUnderstandingRequest({ screenImage: null })).toBe(false);
    expect(
      isVisionUnderstandingRequest({
        screenImage: visionRequest().screenImage,
        screenTask: 'coding',
      }),
    ).toBe(false);
    expect(
      isVisionUnderstandingRequest({
        screenImage: visionRequest().screenImage,
        screenTask: 'debugging',
      }),
    ).toBe(false);
  });

  it('includes grounded vision guidance and untrusted-image rules', () => {
    const guidance = buildVisionUnderstandingGuidance({
      instruction: 'What is on this screen?',
      imageWidth: 800,
      imageHeight: 600,
      mimeType: 'image/png',
    });
    expect(guidance).toContain(VISION_UNDERSTANDING_POLICY);
    expect(guidance).toMatch(/untrusted/i);
    expect(guidance).toMatch(/Do not invent/i);
    expect(guidance).toMatch(/M28|coding solutions/i);
    expect(guidance).toMatch(/M29|debugging/i);
    expect(guidance).toContain('What is on this screen?');
  });

  it('does not inject coding or debugging solution templates for vision requests', () => {
    const input = buildAnswerInput(visionRequest());
    expect(input).toMatch(/Vision Understanding/i);
    expect(input).not.toMatch(/Provide a complete solution with code/i);
    expect(input).not.toMatch(/root-cause diagnosis template/i);
    expect(input).toMatch(/Do not generate coding solutions/i);
  });

  it('does not treat ordinary text requests as vision', () => {
    const input = buildAnswerInput({
      requestId: '11111111-1111-4111-8111-111111111111',
      questionId: '22222222-2222-4222-8222-222222222222',
      questionText: 'What is a mutex?',
      triggerType: 'question',
      conversationMode: 'technical_interview',
      responseStyle: 'concise',
      outputLanguage: 'same',
      segments: [
        {
          segmentId: 'seg-1',
          text: 'What is a mutex?',
          finalizedAtMs: 1,
        },
      ],
    });
    expect(input).not.toMatch(/Vision Understanding/i);
    expect(input).not.toMatch(/attached image/i);
  });
});
