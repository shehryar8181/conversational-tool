import { describe, expect, it, vi } from 'vitest';

import { createAiProviderError } from '../provider/errors.js';
import { FakeTextModelProvider } from '../provider/fake-text-provider.js';
import type {
  TextGenerationRequest,
  TextGenerationResponse,
  TextModelProvider,
} from '../provider/types.js';
import { runWithAiUsageAttributionAsync } from './attribution-context.js';
import { createMeteredTextModelProvider } from './metered-provider.js';
import type { AiUsageEventDraft } from './types.js';

class UsageAwareFakeProvider implements TextModelProvider {
  readonly id = 'openai' as const;
  failWith: Error | null = null;
  usage: TextGenerationResponse['usage'] = {
    inputTokens: 11,
    outputTokens: 4,
    totalTokens: 15,
  };

  async generate(_request: TextGenerationRequest): Promise<TextGenerationResponse> {
    if (this.failWith) {
      throw this.failWith;
    }
    return {
      provider: this.id,
      model: 'fake-model',
      status: 'completed',
      text: '{"ok":true}',
      usage: this.usage,
      providerRequestId: 'req_1',
    };
  }

  async generateStream(
    request: TextGenerationRequest,
    handlers?: { onDelta?: (delta: string) => void },
  ): Promise<TextGenerationResponse> {
    const result = await this.generate(request);
    handlers?.onDelta?.(result.text);
    return result;
  }
}

describe('createMeteredTextModelProvider', () => {
  it('records one succeeded event with provider usage', async () => {
    const inner = new UsageAwareFakeProvider();
    const events: AiUsageEventDraft[] = [];
    const provider = createMeteredTextModelProvider({
      provider: inner,
      recordUsage: (event) => {
        events.push(event);
      },
    });

    await runWithAiUsageAttributionAsync(
      {
        userId: '11111111-1111-1111-1111-111111111111',
        feature: 'answer_generation',
        operation: 'text_generation',
        correlationId: 'corr-1',
      },
      () =>
        provider.generate({
          instructions: 'sys',
          input: 'hi',
          maxOutputTokens: 50,
          operationId: 'corr-1:answer',
        }),
    );

    expect(events).toHaveLength(1);
    expect(events[0]?.outcome).toBe('succeeded');
    expect(events[0]?.feature).toBe('answer_generation');
    expect(events[0]?.usage.inputTokens).toBe(11);
    expect(events[0]?.usage.measurementSource).toBe('provider_reported');
    expect(events[0]?.providerRequestId).toBe('req_1');
  });

  it('records cancelled outcome without inventing tokens', async () => {
    const inner = new UsageAwareFakeProvider();
    inner.failWith = createAiProviderError('cancelled');
    const events: AiUsageEventDraft[] = [];
    const provider = createMeteredTextModelProvider({
      provider: inner,
      recordUsage: (event) => {
        events.push(event);
      },
      defaultAttribution: {
        userId: '11111111-1111-1111-1111-111111111111',
        feature: 'translation',
        operation: 'translation',
      },
    });

    await expect(
      provider.generate({
        instructions: 'sys',
        input: 'hi',
        maxOutputTokens: 20,
        operationId: 'x:translate',
      }),
    ).rejects.toMatchObject({ category: 'cancelled' });

    expect(events).toHaveLength(1);
    expect(events[0]?.outcome).toBe('cancelled');
    expect(events[0]?.usage.measurementSource).toBe('unavailable');
    expect(events[0]?.usage.inputTokens).toBeUndefined();
  });

  it('does not break generation when recorder throws', async () => {
    const inner = new FakeTextModelProvider();
    inner.responseText = 'ok';
    const provider = createMeteredTextModelProvider({
      provider: inner,
      recordUsage: () => {
        throw new Error('db down');
      },
      defaultAttribution: {
        userId: '11111111-1111-1111-1111-111111111111',
        feature: 'answer_generation',
        operation: 'text_generation',
      },
    });

    const result = await provider.generate({
      instructions: 'sys',
      input: 'hi',
      maxOutputTokens: 20,
    });
    expect(result.text).toBe('ok');
  });

  it('infers question_detection from operationId', async () => {
    const inner = new FakeTextModelProvider();
    const events: AiUsageEventDraft[] = [];
    const provider = createMeteredTextModelProvider({
      provider: inner,
      recordUsage: (event) => {
        events.push(event);
      },
    });

    await runWithAiUsageAttributionAsync(
      {
        userId: '11111111-1111-1111-1111-111111111111',
        feature: 'answer_generation',
        operation: 'text_generation',
        correlationId: 'req',
      },
      () =>
        provider.generate({
          instructions: 'sys',
          input: 'q',
          maxOutputTokens: 20,
          operationId: 'req:detect',
        }),
    );

    expect(events[0]?.feature).toBe('question_detection');
    expect(events[0]?.operation).toBe('classification');
  });

  it('streams once and records a single event', async () => {
    const inner = new UsageAwareFakeProvider();
    const events: AiUsageEventDraft[] = [];
    const provider = createMeteredTextModelProvider({
      provider: inner,
      recordUsage: (event) => {
        events.push(event);
      },
      defaultAttribution: {
        userId: '11111111-1111-1111-1111-111111111111',
        feature: 'answer_generation',
        operation: 'text_generation',
      },
    });
    const onDelta = vi.fn();
    const generateStream = provider.generateStream?.bind(provider);
    expect(generateStream).toBeTypeOf('function');
    const result = await generateStream!(
      { instructions: 'sys', input: 'hi', maxOutputTokens: 20 },
      { onDelta },
    );
    expect(result.text).toBe('{"ok":true}');
    expect(onDelta).toHaveBeenCalledTimes(1);
    expect(events).toHaveLength(1);
  });
});
