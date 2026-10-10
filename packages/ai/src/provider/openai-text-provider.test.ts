import { describe, expect, it, vi } from 'vitest';

import { createAiProviderError, isAiProviderError, normalizeProviderFailure } from './errors.js';
import { createOpenAiTextProvider, validateTextGenerationRequest } from './openai-text-provider.js';
import { FakeTextModelProvider } from './fake-text-provider.js';

describe('validateTextGenerationRequest', () => {
  it('rejects oversized input', () => {
    expect(() =>
      validateTextGenerationRequest({
        instructions: 'sys',
        input: 'x'.repeat(30_000),
        maxOutputTokens: 100,
      }),
    ).toThrow(/invalid/i);
  });

  it('rejects invalid maxOutputTokens', () => {
    expect(() =>
      validateTextGenerationRequest({
        instructions: 'sys',
        input: 'hello',
        maxOutputTokens: 0,
      }),
    ).toThrow(/invalid/i);
  });
});

describe('OpenAiTextProvider', () => {
  it('requires an API key', () => {
    try {
      createOpenAiTextProvider({
        apiKey: '',
        model: 'gpt-4.1-nano',
        requestTimeoutMs: 1000,
      });
      expect.fail('expected throw');
    } catch (error) {
      expect(isAiProviderError(error)).toBe(true);
      expect((error as { category: string }).category).toBe('missing_configuration');
    }
  });

  it('maps Responses API success into the neutral contract', async () => {
    const create = vi.fn(async () => ({
      id: 'resp_test',
      status: 'completed',
      model: 'gpt-4.1-nano',
      output_text: '{"hello":"world"}',
      usage: { input_tokens: 10, output_tokens: 5, total_tokens: 15 },
    }));

    const provider = createOpenAiTextProvider({
      apiKey: 'test-key',
      model: 'gpt-4.1-nano',
      requestTimeoutMs: 5_000,
      client: { responses: { create } } as never,
    });

    const result = await provider.generate({
      instructions: 'Return JSON.',
      input: 'ping',
      maxOutputTokens: 50,
      operationId: 'op-1',
      outputFormat: {
        type: 'json_schema',
        name: 'demo',
        strict: true,
        schema: {
          type: 'object',
          additionalProperties: false,
          properties: { hello: { type: 'string' } },
          required: ['hello'],
        },
      },
    });

    expect(result.provider).toBe('openai');
    expect(result.model).toBe('gpt-4.1-nano');
    expect(result.status).toBe('completed');
    expect(result.text).toBe('{"hello":"world"}');
    expect(result.usage?.totalTokens).toBe(15);
    expect(result.providerRequestId).toBe('resp_test');
    expect(create).toHaveBeenCalledOnce();
    const requestBody = create.mock.calls.at(0)?.at(0) as Record<string, unknown> | undefined;
    expect(requestBody).toMatchObject({
      model: 'gpt-4.1-nano',
      store: false,
      max_output_tokens: 50,
      text: {
        format: {
          type: 'json_schema',
          name: 'demo',
          strict: true,
        },
      },
    });
  });

  it('rejects empty model output', async () => {
    const provider = createOpenAiTextProvider({
      apiKey: 'test-key',
      model: 'gpt-4.1-nano',
      requestTimeoutMs: 5_000,
      client: {
        responses: {
          create: async () => ({ status: 'completed', output_text: '   ' }),
        },
      } as never,
    });

    await expect(
      provider.generate({
        instructions: 'x',
        input: 'y',
        maxOutputTokens: 20,
      }),
    ).rejects.toMatchObject({ category: 'invalid_response' });
  });

  it('normalizes invalid_json_schema as invalid_request with diagnostics', () => {
    const normalized = normalizeProviderFailure(
      Object.assign(new Error('Invalid schema'), {
        status: 400,
        code: 'invalid_json_schema',
        type: 'invalid_request_error',
        param: 'text.format.schema',
      }),
    );
    expect(normalized.category).toBe('invalid_request');
    expect(normalized.diagnostics).toMatchObject({
      status: 400,
      code: 'invalid_json_schema',
      param: 'text.format.schema',
    });
  });

  it('normalizes auth failures', async () => {
    const provider = createOpenAiTextProvider({
      apiKey: 'test-key',
      model: 'gpt-4.1-nano',
      requestTimeoutMs: 5_000,
      client: {
        responses: {
          create: async () => {
            const error = Object.assign(new Error('Incorrect API key provided'), { status: 401 });
            throw error;
          },
        },
      } as never,
    });

    await expect(
      provider.generate({
        instructions: 'x',
        input: 'y',
        maxOutputTokens: 20,
      }),
    ).rejects.toMatchObject({ category: 'authentication_failed' });
  });

  it('normalizes rate limits and timeouts', async () => {
    expect(
      normalizeProviderFailure(Object.assign(new Error('rate limit'), { status: 429 })).category,
    ).toBe('rate_limited');
    expect(
      normalizeProviderFailure(Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' })).category,
    ).toBe('timeout');
    expect(createAiProviderError('quota_exceeded').retryable).toBe(false);
  });
});

describe('extractJsonStringField', () => {
  it('reads a partial answerText field while JSON is still streaming', async () => {
    const { extractJsonStringField } = await import('./openai-text-provider.js');
    expect(extractJsonStringField('{"answerText":"JavaScript is', 'answerText')).toBe(
      'JavaScript is',
    );
    expect(
      extractJsonStringField(
        '{"answerText":"Hello \\"world\\"","requiresPersonalization":false}',
        'answerText',
      ),
    ).toBe('Hello "world"');
  });
});

describe('FakeTextModelProvider', () => {
  it('returns configured text without SDK types', async () => {
    const provider = new FakeTextModelProvider();
    provider.responseText = 'ok';
    const result = await provider.generate({
      instructions: 'a',
      input: 'b',
      maxOutputTokens: 10,
    });
    expect(result.text).toBe('ok');
    expect(result.provider).toBe('openai');
  });
});
