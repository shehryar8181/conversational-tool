import { describe, expect, it } from 'vitest';

import { createAiProviderError } from '../provider/errors.js';
import { FakeTextModelProvider } from '../provider/fake-text-provider.js';
import { createAnswerEngine, validateAnswerRequest } from './answer-service.js';
import { FakeAnswerEngine } from './fake-answer-engine.js';
import {
  MAX_ANSWER_CHARS,
  answerModelResultSchema,
  recoverTruncatedAnswerPayload,
} from './result-schema.js';
import { buildAnswerInput, buildAnswerInstructions } from './prompt.js';

const baseRequest = {
  requestId: '00000000-0000-4000-8000-000000000001',
  questionId: '00000000-0000-4000-8000-000000000002',
  questionText: 'What is the difference between authentication and authorization?',
  triggerType: 'question' as const,
  conversationMode: 'general' as const,
  responseStyle: 'concise' as const,
  outputLanguage: 'same',
  languageHint: 'en',
  segments: [
    {
      segmentId: 'seg-1',
      text: 'What is the difference between authentication and authorization?',
      language: 'en',
      finalizedAtMs: 1,
    },
  ],
};

describe('answer result schema', () => {
  it('accepts a valid answer', () => {
    const parsed = answerModelResultSchema.parse({
      answerText: 'Authentication verifies identity; authorization checks permissions.',
      responseLanguage: 'en',
      requiresPersonalization: false,
    });
    expect(parsed.answerText).toContain('Authentication');
  });

  it('accepts null responseLanguage for strict schemas', () => {
    const parsed = answerModelResultSchema.parse({
      answerText: 'A short answer.',
      responseLanguage: null,
      requiresPersonalization: false,
    });
    expect(parsed.responseLanguage).toBeNull();
  });

  it('rejects empty answers', () => {
    expect(
      answerModelResultSchema.safeParse({
        answerText: '',
        responseLanguage: null,
        requiresPersonalization: false,
      }).success,
    ).toBe(false);
  });

  it('accepts slightly oversize answers for later truncation', () => {
    const oversize = 'x'.repeat(MAX_ANSWER_CHARS + 500);
    expect(
      answerModelResultSchema.safeParse({
        answerText: oversize,
        responseLanguage: 'en',
        requiresPersonalization: false,
      }).success,
    ).toBe(true);
  });

  it('recovers truncated JSON answerText payloads', () => {
    const body =
      'I would use timeouts, a concurrency limiter, retries with jitter, and isolate failures behind a circuit breaker so one dependency cannot take down the process.';
    const truncated = `{"answerText":"${body.replace(/"/g, '\\"')}`;
    const recovered = recoverTruncatedAnswerPayload(truncated);
    expect(recovered?.answerText).toContain('circuit breaker');
    expect(recovered?.requiresPersonalization).toBe(false);
  });
});

describe('answer prompt', () => {
  it('keeps question text out of system instructions and includes humanization', () => {
    const instructions = buildAnswerInstructions();
    expect(instructions).toMatch(/untrusted/i);
    expect(instructions).toMatch(/Humanization/i);
    expect(instructions).toMatch(/empty filler/i);
    expect(instructions).toMatch(/professional profile facts/i);
    expect(instructions).not.toContain(baseRequest.questionText);

    const input = buildAnswerInput(baseRequest);
    expect(input).toContain(baseRequest.questionText);
    expect(input).toContain('Mode: general');
    expect(input).toMatch(/Style: concise/);
    expect(input).toMatch(/second rewritten draft/i);
    expect(input).not.toMatch(/User-provided professional context/i);
  });

  it('includes selected profile context only when provided', () => {
    const input = buildAnswerInput({
      ...baseRequest,
      profileContext: {
        categories: ['background'],
        lines: ['Current role (user-provided): Senior Engineer'],
        estimatedChars: 40,
      },
    });
    expect(input).toContain(baseRequest.questionText);
    expect(input).toMatch(/User-provided professional context/i);
    expect(input).toContain('Senior Engineer');
  });
});

describe('validateAnswerRequest', () => {
  it('rejects empty question text', () => {
    expect(() =>
      validateAnswerRequest({
        ...baseRequest,
        questionText: '   ',
      }),
    ).toThrow(/context|insufficient/i);
  });

  it('rejects empty segment context', () => {
    expect(() =>
      validateAnswerRequest({
        ...baseRequest,
        segments: [],
      }),
    ).toThrow(/context|insufficient/i);
  });
});

describe('FakeAnswerEngine', () => {
  it('preserves questionId and avoids inventing personal history', async () => {
    const engine = new FakeAnswerEngine();
    const result = await engine.generate({
      ...baseRequest,
      questionText: 'Tell me about your background and experience.',
    });
    expect(result.questionId).toBe(baseRequest.questionId);
    expect(result.status).toBe('completed');
    expect(result.requiresPersonalization).toBe(true);
    expect(result.answerText).toMatch(/\[describe a relevant project\]/);
    expect(result.answerText).not.toMatch(/Certainly|previous company/i);
  });

  it('answers directly without echoing the question as a template', async () => {
    const engine = new FakeAnswerEngine();
    const result = await engine.generate(baseRequest);
    expect(result.answerText).toMatch(/Authentication verifies/i);
    expect(result.answerText).not.toMatch(/^Here is a concise answer to:/i);
  });

  it('uses language hint when outputLanguage is same', async () => {
    const engine = new FakeAnswerEngine();
    const result = await engine.generate({
      ...baseRequest,
      outputLanguage: 'same',
      languageHint: 'ur',
    });
    expect(result.responseLanguage).toBe('ur');
  });
});

describe('createAnswerEngine', () => {
  it('uses the M16 text provider and validates structured output', async () => {
    const textProvider = new FakeTextModelProvider();
    textProvider.responseText = JSON.stringify({
      answerText: 'Authentication verifies who you are; authorization decides what you can do.',
      responseLanguage: 'en',
      requiresPersonalization: false,
    });
    const engine = createAnswerEngine({ textProvider, maxOutputTokens: 200 });
    const result = await engine.generate(baseRequest);
    expect(result.answerText).toContain('Authentication');
    expect(result.questionId).toBe(baseRequest.questionId);
    expect(textProvider.lastRequest?.outputFormat?.type).toBe('json_schema');
    expect(textProvider.lastRequest?.operationId).toContain(':answer');
  });

  it('rejects malformed provider JSON', async () => {
    const textProvider = new FakeTextModelProvider();
    textProvider.responseText = '{"answerText":""}';
    const engine = createAnswerEngine({ textProvider, maxOutputTokens: 200 });
    await expect(engine.generate(baseRequest)).rejects.toMatchObject({
      code: 'ASSISTANCE_INVALID_MODEL_OUTPUT',
    });
  });

  it('recovers truncated provider JSON instead of failing as unusable', async () => {
    const textProvider = new FakeTextModelProvider();
    textProvider.responseText =
      '{"answerText":"Use per-request timeouts, a bounded concurrency pool, idempotent retries with jitter, and a circuit breaker so one failing dependency cannot take down the API.",';
    const engine = createAnswerEngine({ textProvider, maxOutputTokens: 200 });
    const result = await engine.generate(baseRequest);
    expect(result.status).toBe('completed');
    expect(result.answerText).toMatch(/circuit breaker/i);
  });

  it('truncates oversize validated answers instead of rejecting them', async () => {
    const textProvider = new FakeTextModelProvider();
    const oversize = `${'Architecture detail. '.repeat(300)}Final note.`;
    textProvider.responseText = JSON.stringify({
      answerText: oversize,
      responseLanguage: 'en',
      requiresPersonalization: false,
    });
    const engine = createAnswerEngine({
      textProvider,
      maxOutputTokens: 200,
      maxAnswerChars: 200,
    });
    const result = await engine.generate(baseRequest);
    expect(result.answerText.length).toBeLessThanOrEqual(200);
    expect(result.answerText).toMatch(/Architecture detail/i);
  });

  it('maps provider rate limits', async () => {
    const textProvider = new FakeTextModelProvider();
    textProvider.failWith = createAiProviderError('rate_limited');
    const engine = createAnswerEngine({ textProvider, maxOutputTokens: 200 });
    await expect(engine.generate(baseRequest)).rejects.toMatchObject({
      code: 'ASSISTANCE_RATE_LIMITED',
    });
  });

  it('handles cancellation', async () => {
    const textProvider = new FakeTextModelProvider();
    const controller = new AbortController();
    controller.abort();
    const engine = createAnswerEngine({ textProvider, maxOutputTokens: 200 });
    await expect(
      engine.generate({
        ...baseRequest,
        abortSignal: controller.signal,
      }),
    ).rejects.toMatchObject({ code: 'ASSISTANCE_CANCELLED' });
  });
});
