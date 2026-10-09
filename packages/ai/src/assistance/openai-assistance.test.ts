import { describe, expect, it, vi } from 'vitest';

import { createAiProviderError } from '../provider/errors.js';
import { FakeTextModelProvider } from '../provider/fake-text-provider.js';
import { assistanceModelResultSchema, normalizeAssistanceResult } from './result-schema.js';
import { FakeConversationAssistanceService } from './fake-assistance.js';
import {
  createConversationAssistanceService,
  createOpenAiAssistanceService,
} from './openai-assistance.js';
import { buildAssistanceInput, buildAssistanceInstructions } from './prompt.js';

describe('assistance result schema', () => {
  it('accepts a valid suggestion', () => {
    const parsed = assistanceModelResultSchema.parse({
      shouldSuggest: true,
      triggerType: 'question',
      suggestedReply: 'Yes, I can help with that.',
      responseLanguage: 'en',
      requiresPersonalization: false,
    });
    expect(normalizeAssistanceResult(parsed).suggestedReply).toContain('help');
  });

  it('rejects fabricated suggestions when shouldSuggest is false', () => {
    const parsed = assistanceModelResultSchema.safeParse({
      shouldSuggest: false,
      triggerType: 'none',
      suggestedReply: 'still inventing',
      requiresPersonalization: false,
    });
    expect(parsed.success).toBe(false);
  });

  it('rejects contradictory triggerType', () => {
    const parsed = assistanceModelResultSchema.safeParse({
      shouldSuggest: true,
      triggerType: 'none',
      suggestedReply: 'hello',
      requiresPersonalization: false,
    });
    expect(parsed.success).toBe(false);
  });
});

describe('prompt construction', () => {
  it('keeps transcript content out of system instructions', () => {
    const instructions = buildAssistanceInstructions();
    expect(instructions).toMatch(/untrusted/i);
    expect(instructions).not.toContain('secret password');

    const input = buildAssistanceInput({
      requestId: '00000000-0000-4000-8000-000000000001',
      automatic: true,
      conversationMode: 'interview',
      responseStyle: 'concise',
      outputLanguage: 'same',
      segments: [
        {
          segmentId: 'seg-1',
          text: 'What is your greatest strength?',
          language: 'en',
          finalizedAtMs: Date.now(),
        },
      ],
    });
    expect(input).toContain('What is your greatest strength?');
    expect(input).toContain('Mode: interview');
  });
});

describe('FakeConversationAssistanceService', () => {
  it('skips automatic non-questions and suggests for questions', async () => {
    const service = new FakeConversationAssistanceService();
    const skip = await service.generate({
      requestId: '00000000-0000-4000-8000-000000000001',
      automatic: true,
      conversationMode: 'general',
      responseStyle: 'concise',
      outputLanguage: 'en',
      segments: [
        {
          segmentId: 'a',
          text: 'The weather is nice today.',
          finalizedAtMs: 1,
        },
      ],
    });
    expect(skip.shouldSuggest).toBe(false);

    const suggest = await service.generate({
      requestId: '00000000-0000-4000-8000-000000000002',
      automatic: true,
      conversationMode: 'general',
      responseStyle: 'concise',
      outputLanguage: 'ur',
      segments: [
        {
          segmentId: 'b',
          text: 'Can you explain your approach?',
          language: 'en',
          finalizedAtMs: 2,
        },
      ],
    });
    expect(suggest.shouldSuggest).toBe(true);
    expect(suggest.triggerType).toBe('question');
    expect(suggest.responseLanguage).toBe('ur');
  });

  it('uses placeholders instead of inventing personal experience', async () => {
    const service = new FakeConversationAssistanceService();
    const result = await service.generate({
      requestId: '00000000-0000-4000-8000-000000000003',
      automatic: false,
      conversationMode: 'interview',
      responseStyle: 'balanced',
      outputLanguage: 'same',
      segments: [
        {
          segmentId: 'c',
          text: 'Tell me about your background and experience.',
          language: 'en',
          finalizedAtMs: 3,
        },
      ],
    });
    expect(result.requiresPersonalization).toBe(true);
    expect(result.suggestedReply).toMatch(/\[describe a relevant project\]/);
  });

  it('fails on empty context', async () => {
    const service = new FakeConversationAssistanceService();
    await expect(
      service.generate({
        requestId: '00000000-0000-4000-8000-000000000004',
        automatic: false,
        conversationMode: 'general',
        responseStyle: 'concise',
        outputLanguage: 'same',
        segments: [],
      }),
    ).rejects.toMatchObject({ code: 'ASSISTANCE_INSUFFICIENT_CONTEXT' });
  });
});

describe('ConversationAssistanceService via TextModelProvider', () => {
  it('uses the neutral text provider and validates structured output', async () => {
    const textProvider = new FakeTextModelProvider();
    textProvider.responseText = JSON.stringify({
      shouldSuggest: true,
      triggerType: 'question',
      suggestedReply: 'A short answer.',
      responseLanguage: 'en',
      requiresPersonalization: false,
    });
    const service = createConversationAssistanceService({
      textProvider,
      maxOutputTokens: 200,
    });
    const result = await service.generate({
      requestId: '00000000-0000-4000-8000-000000000010',
      automatic: false,
      conversationMode: 'general',
      responseStyle: 'concise',
      outputLanguage: 'same',
      segments: [{ segmentId: 's1', text: 'What is next?', finalizedAtMs: 1 }],
    });
    expect(result.shouldSuggest).toBe(true);
    expect(textProvider.lastRequest?.outputFormat?.type).toBe('json_schema');
  });

  it('maps provider rate limits to assistance errors', async () => {
    const textProvider = new FakeTextModelProvider();
    textProvider.failWith = createAiProviderError('rate_limited');
    const service = createConversationAssistanceService({
      textProvider,
      maxOutputTokens: 200,
    });
    await expect(
      service.generate({
        requestId: '00000000-0000-4000-8000-000000000011',
        automatic: false,
        conversationMode: 'general',
        responseStyle: 'concise',
        outputLanguage: 'en',
        segments: [{ segmentId: 's1', text: 'Hello?', finalizedAtMs: 1 }],
      }),
    ).rejects.toMatchObject({ code: 'ASSISTANCE_RATE_LIMITED' });
  });
});

describe('OpenAiAssistanceService', () => {
  it('requires an API key', () => {
    expect(() =>
      createOpenAiAssistanceService({
        apiKey: '',
        model: 'gpt-4.1-nano',
        requestTimeoutMs: 1000,
        maxOutputTokens: 200,
      }),
    ).toThrow(/not configured|configured/i);
  });

  it('validates structured model output', async () => {
    const create = vi.fn(async () => ({
      output_text: JSON.stringify({
        shouldSuggest: true,
        triggerType: 'request',
        suggestedReply: 'I can follow up tomorrow.',
        responseLanguage: 'en',
        requiresPersonalization: false,
      }),
    }));
    const service = createOpenAiAssistanceService({
      apiKey: 'test-key',
      model: 'gpt-4.1-nano',
      requestTimeoutMs: 5_000,
      maxOutputTokens: 200,
      client: { responses: { create } } as never,
    });

    const result = await service.generate({
      requestId: '00000000-0000-4000-8000-000000000005',
      automatic: false,
      conversationMode: 'meeting',
      responseStyle: 'concise',
      outputLanguage: 'same',
      segments: [{ segmentId: 's1', text: 'Could you send the notes?', finalizedAtMs: 1 }],
    });
    expect(result.shouldSuggest).toBe(true);
    expect(create).toHaveBeenCalledOnce();
  });

  it('rejects malformed model JSON', async () => {
    const service = createOpenAiAssistanceService({
      apiKey: 'test-key',
      model: 'gpt-4.1-nano',
      requestTimeoutMs: 5_000,
      maxOutputTokens: 200,
      client: {
        responses: {
          create: async () => ({ output_text: '{"shouldSuggest": true}' }),
        },
      } as never,
    });

    await expect(
      service.generate({
        requestId: '00000000-0000-4000-8000-000000000006',
        automatic: true,
        conversationMode: 'general',
        responseStyle: 'concise',
        outputLanguage: 'en',
        segments: [{ segmentId: 's1', text: 'Why?', finalizedAtMs: 1 }],
      }),
    ).rejects.toMatchObject({ code: 'ASSISTANCE_INVALID_MODEL_OUTPUT' });
  });
});
