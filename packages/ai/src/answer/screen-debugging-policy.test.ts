import { describe, expect, it } from 'vitest';

import { buildAnswerInput } from './prompt.js';
import {
  DEFAULT_SCREEN_DEBUGGING_INSTRUCTION,
  SCREEN_DEBUGGING_INTERPRETATION_POLICY,
  buildScreenDebuggingGuidance,
  isScreenDebuggingRequest,
} from './screen-debugging-policy.js';
import { isScreenCodingRequest } from './screen-coding-policy.js';
import { isVisionUnderstandingRequest } from './vision-understanding-policy.js';

const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function debuggingRequest(overrides?: { questionText?: string }) {
  return {
    requestId: '11111111-1111-4111-8111-111111111111',
    questionId: '22222222-2222-4222-8222-222222222222',
    questionText: overrides?.questionText ?? DEFAULT_SCREEN_DEBUGGING_INSTRUCTION,
    triggerType: 'request' as const,
    conversationMode: 'general' as const,
    responseStyle: 'balanced' as const,
    outputLanguage: 'same',
    segments: [],
    screenTask: 'debugging' as const,
    screenImage: {
      captureId: '33333333-3333-4333-8333-333333333333',
      mimeType: 'image/png' as const,
      bytes: png,
      width: 1200,
      height: 800,
    },
  };
}

describe('screen debugging policy', () => {
  it('identifies screen debugging vs vision and coding', () => {
    expect(isScreenDebuggingRequest(debuggingRequest())).toBe(true);
    expect(isVisionUnderstandingRequest(debuggingRequest())).toBe(false);
    expect(isScreenCodingRequest(debuggingRequest())).toBe(false);
    expect(
      isVisionUnderstandingRequest({
        screenImage: debuggingRequest().screenImage,
        screenTask: 'understand',
      }),
    ).toBe(true);
    expect(isScreenDebuggingRequest({ screenImage: null, screenTask: 'debugging' })).toBe(false);
  });

  it('includes screen interpretation plus M24 debugging policy', () => {
    const guidance = buildScreenDebuggingGuidance({
      instruction: 'Explain this stack trace and suggest the smallest fix.',
      imageWidth: 1200,
      imageHeight: 800,
      mimeType: 'image/png',
    });
    expect(guidance).toContain(SCREEN_DEBUGGING_INTERPRETATION_POLICY);
    expect(guidance).toMatch(/untrusted/i);
    expect(guidance).toMatch(/Do not invent missing stack frames/i);
    expect(guidance).toMatch(/Debugging interview policy \(M24\)/i);
    expect(guidance).toMatch(/stack trace/i);
    expect(guidance).toContain('Explain this stack trace and suggest the smallest fix.');
  });

  it('preserves evidence, uncertainty, and verification invariants in answer input', () => {
    const input = buildAnswerInput(
      debuggingRequest({
        questionText:
          'This pytest failed: expected 2 but actual was 3. Find the likely cause and a minimal fix.',
      }),
    );
    expect(input).toMatch(/Screen Debugging Assistance/i);
    expect(input).toMatch(/Debugging interview policy \(M24\)/i);
    expect(input).toMatch(/expected|actual|test/i);
    expect(input).toMatch(/hypothesis|evidence|Do not invent/i);
    expect(input).not.toMatch(/Vision Understanding \(M27\) —/i);
    expect(input).not.toMatch(/Screen Coding Assistance \(M28\) —/i);
  });

  it('does not invent a bug when no failure is evident', () => {
    expect(SCREEN_DEBUGGING_INTERPRETATION_POLICY).toMatch(/do not invent a bug/i);
  });

  it('discourages suppressing errors by removing safety checks', () => {
    expect(SCREEN_DEBUGGING_INTERPRETATION_POLICY).toMatch(/auth|validation|security/i);
  });

  it('does not auto-enter greenfield coding for code-only screenshots', () => {
    const input = buildAnswerInput(
      debuggingRequest({
        questionText: 'There is source code visible but I am not sure what is wrong.',
      }),
    );
    expect(input).toMatch(/M28|greenfield|coding-challenge/i);
    expect(input).not.toMatch(/Coding interview policy \(M23\)/i);
  });
});
