import { describe, expect, it } from 'vitest';

import { FakeTextModelProvider } from '../provider/fake-text-provider.js';
import {
  buildProviderInput,
  createAnswerEngine,
  resolveAnswerOperationSuffix,
  validateAnswerRequest,
} from './answer-service.js';
import { DEFAULT_VISION_UNDERSTANDING_INSTRUCTION } from './vision-understanding-policy.js';

const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

describe('vision answer generation', () => {
  it('allows empty transcript segments when a screenshot is attached', () => {
    expect(() =>
      validateAnswerRequest({
        requestId: '11111111-1111-4111-8111-111111111111',
        questionId: '22222222-2222-4222-8222-222222222222',
        questionText: DEFAULT_VISION_UNDERSTANDING_INSTRUCTION,
        triggerType: 'request',
        conversationMode: 'general',
        responseStyle: 'balanced',
        outputLanguage: 'same',
        segments: [],
        screenImage: {
          captureId: '33333333-3333-4333-8333-333333333333',
          mimeType: 'image/png',
          bytes: png,
          width: 100,
          height: 80,
        },
      }),
    ).not.toThrow();
  });

  it('builds multimodal provider input with exactly one high-detail image part', () => {
    const input = buildProviderInput({
      requestId: '11111111-1111-4111-8111-111111111111',
      questionId: '22222222-2222-4222-8222-222222222222',
      questionText: 'Summarize this slide.',
      triggerType: 'request',
      conversationMode: 'general',
      responseStyle: 'concise',
      outputLanguage: 'same',
      segments: [],
      screenImage: {
        captureId: '33333333-3333-4333-8333-333333333333',
        mimeType: 'image/png',
        bytes: png,
        width: 100,
        height: 80,
      },
    });
    expect(Array.isArray(input)).toBe(true);
    if (Array.isArray(input)) {
      expect(input).toHaveLength(2);
      expect(input[0]?.type).toBe('input_text');
      expect(input[1]).toMatchObject({
        type: 'input_image',
        mimeType: 'image/png',
        detail: 'high',
      });
    }
  });

  it('routes screen understanding through the vision operation suffix (not :answer)', () => {
    expect(
      resolveAnswerOperationSuffix({
        requestId: '11111111-1111-4111-8111-111111111111',
        questionId: '22222222-2222-4222-8222-222222222222',
        questionText: 'x',
        triggerType: 'request',
        conversationMode: 'general',
        responseStyle: 'balanced',
        outputLanguage: 'same',
        segments: [],
        screenImage: {
          captureId: '33333333-3333-4333-8333-333333333333',
          mimeType: 'image/png',
          bytes: png,
          width: 10,
          height: 10,
        },
        screenTask: 'understand',
      }),
    ).toBe('vision');
    expect(
      resolveAnswerOperationSuffix({
        requestId: '11111111-1111-4111-8111-111111111111',
        questionId: '22222222-2222-4222-8222-222222222222',
        questionText: 'x',
        triggerType: 'question',
        conversationMode: 'general',
        responseStyle: 'balanced',
        outputLanguage: 'same',
        segments: [{ segmentId: 's1', text: 'hi', finalizedAtMs: 1 }],
      }),
    ).toBe('answer');
  });

  it('keeps ordinary text requests as strings without image parts', () => {
    const input = buildProviderInput({
      requestId: '11111111-1111-4111-8111-111111111111',
      questionId: '22222222-2222-4222-8222-222222222222',
      questionText: 'What is CAP theorem?',
      triggerType: 'question',
      conversationMode: 'technical_interview',
      responseStyle: 'concise',
      outputLanguage: 'same',
      segments: [{ segmentId: 's1', text: 'What is CAP theorem?', finalizedAtMs: 1 }],
    });
    expect(typeof input).toBe('string');
    expect(input).not.toMatch(/Vision Understanding/i);
  });

  it('generates a mocked vision answer through the answer engine', async () => {
    const provider = new FakeTextModelProvider();
    provider.responseText = JSON.stringify({
      answerText: 'The screenshot shows a blank settings panel.',
      responseLanguage: null,
      requiresPersonalization: false,
    });
    const engine = createAnswerEngine({ textProvider: provider, maxOutputTokens: 400 });
    const result = await engine.generate({
      requestId: '11111111-1111-4111-8111-111111111111',
      questionId: '22222222-2222-4222-8222-222222222222',
      questionText: DEFAULT_VISION_UNDERSTANDING_INSTRUCTION,
      triggerType: 'request',
      conversationMode: 'coding',
      responseStyle: 'balanced',
      outputLanguage: 'same',
      segments: [],
      screenImage: {
        captureId: '33333333-3333-4333-8333-333333333333',
        mimeType: 'image/png',
        bytes: png,
        width: 640,
        height: 480,
      },
    });
    expect(result.status).toBe('completed');
    expect(result.answerText).toMatch(/settings panel/i);
    expect(Array.isArray(provider.lastRequest?.input)).toBe(true);
  });

  it('builds a single multimodal debugging request with M24 policy (no second OCR call)', async () => {
    const provider = new FakeTextModelProvider();
    provider.responseText = JSON.stringify({
      answerText:
        'Likely null dereference at the highlighted line. Guard the optional value before use. ```ts\nif (!value) return;\n``` Verify with the failing test.',
      responseLanguage: null,
      requiresPersonalization: false,
    });
    const engine = createAnswerEngine({ textProvider: provider, maxOutputTokens: 800 });
    const result = await engine.generate({
      requestId: '11111111-1111-4111-8111-111111111111',
      questionId: '22222222-2222-4222-8222-222222222222',
      questionText: 'Why is this code throwing an error?',
      triggerType: 'request',
      conversationMode: 'debugging',
      responseStyle: 'balanced',
      outputLanguage: 'same',
      segments: [],
      screenTask: 'debugging',
      screenImage: {
        captureId: '33333333-3333-4333-8333-333333333333',
        mimeType: 'image/png',
        bytes: png,
        width: 1024,
        height: 768,
      },
    });
    expect(result.status).toBe('completed');
    expect(provider.lastRequest).toBeTruthy();
    const input = provider.lastRequest?.input;
    expect(Array.isArray(input)).toBe(true);
    if (Array.isArray(input)) {
      expect(input).toHaveLength(2);
      expect(input[0]?.type).toBe('input_text');
      if (input[0]?.type === 'input_text') {
        expect(input[0].text).toMatch(/Screen Debugging Assistance/i);
        expect(input[0].text).toMatch(/Debugging interview policy \(M24\)/i);
        expect(input[0].text).not.toMatch(/Vision Understanding \(M27\) —/i);
        expect(input[0].text).not.toMatch(/Screen Coding Assistance \(M28\) —/i);
      }
      expect(input[1]).toMatchObject({ type: 'input_image', mimeType: 'image/png' });
    }
  });

  it('builds a single multimodal coding request with M23 policy (no second OCR call)', async () => {
    const provider = new FakeTextModelProvider();
    provider.responseText = JSON.stringify({
      answerText: 'Use two pointers. ```python\ndef twoSum(nums, target):\n  return []\n``` O(n) time.',
      responseLanguage: null,
      requiresPersonalization: false,
    });
    const engine = createAnswerEngine({ textProvider: provider, maxOutputTokens: 800 });
    const result = await engine.generate({
      requestId: '11111111-1111-4111-8111-111111111111',
      questionId: '22222222-2222-4222-8222-222222222222',
      questionText: 'Solve this problem in Python using the visible signature.',
      triggerType: 'request',
      conversationMode: 'coding',
      responseStyle: 'balanced',
      outputLanguage: 'same',
      segments: [],
      screenTask: 'coding',
      screenImage: {
        captureId: '33333333-3333-4333-8333-333333333333',
        mimeType: 'image/png',
        bytes: png,
        width: 1024,
        height: 768,
      },
    });
    expect(result.status).toBe('completed');
    expect(provider.lastRequest).toBeTruthy();
    const input = provider.lastRequest?.input;
    expect(Array.isArray(input)).toBe(true);
    if (Array.isArray(input)) {
      expect(input).toHaveLength(2);
      expect(input[0]?.type).toBe('input_text');
      if (input[0]?.type === 'input_text') {
        expect(input[0].text).toMatch(/Screen Coding Assistance/i);
        expect(input[0].text).toMatch(/Coding interview policy \(M23\)/i);
        expect(input[0].text).not.toMatch(/Vision Understanding \(M27\)/i);
      }
      expect(input[1]).toMatchObject({ type: 'input_image', mimeType: 'image/png' });
    }
  });
});
