import { ModelCatalog, ModelRouter, validateRoutingPolicy } from '@project/models';
import { describe, expect, it } from 'vitest';

import { createAiProviderError } from '../provider/errors.js';
import { FakeTextModelProvider } from '../provider/fake-text-provider.js';
import { createRoutedTextModelProvider } from './routed-text-provider.js';

function createRouter() {
  const catalog = ModelCatalog.fromSeed({
    textModel: 'text-model',
    visionModel: 'vision-model',
    transcriptionModel: 'transcribe-model',
  });
  const override = validateRoutingPolicy(catalog, {
    operation: 'answer_generation',
    primaryModelId: 'openai.text.default',
    fallbackModelIds: ['openai.vision.default'],
    allowFallback: true,
  });
  return new ModelRouter({
    catalog,
    overrides: new Map([['answer_generation', override]]),
  });
}

describe('createRoutedTextModelProvider', () => {
  it('sets the routed provider-facing model on the request', async () => {
    const inner = new FakeTextModelProvider('factory-model');
    const provider = createRoutedTextModelProvider({
      provider: inner,
      router: createRouter(),
      defaultOperation: 'answer_generation',
    });

    const response = await provider.generate({
      instructions: 'sys',
      input: 'hi',
      maxOutputTokens: 16,
    });

    expect(inner.lastRequest?.model).toBe('text-model');
    expect(response.model).toBe('text-model');
  });

  it('falls back to the next compatible model on transient failure', async () => {
    const inner = new FakeTextModelProvider('factory-model');
    inner.failSequence = [createAiProviderError('rate_limited')];
    const provider = createRoutedTextModelProvider({
      provider: inner,
      router: createRouter(),
      defaultOperation: 'answer_generation',
    });

    const response = await provider.generate({
      instructions: 'sys',
      input: 'hi',
      maxOutputTokens: 16,
    });

    expect(inner.requests.map((req) => req.model)).toEqual(['text-model', 'vision-model']);
    expect(response.model).toBe('vision-model');
  });

  it('does not fallback after authentication failure', async () => {
    const inner = new FakeTextModelProvider('factory-model');
    inner.failWith = createAiProviderError('authentication_failed');
    const provider = createRoutedTextModelProvider({
      provider: inner,
      router: createRouter(),
      defaultOperation: 'answer_generation',
    });

    await expect(
      provider.generate({
        instructions: 'sys',
        input: 'hi',
        maxOutputTokens: 16,
      }),
    ).rejects.toMatchObject({ category: 'authentication_failed' });
    expect(inner.requests).toHaveLength(1);
  });

  it('does not fallback on timeout without partial output (M54 uncertain outcome)', async () => {
    const inner = new FakeTextModelProvider('factory-model');
    inner.failWith = createAiProviderError('timeout');
    const provider = createRoutedTextModelProvider({
      provider: inner,
      router: createRouter(),
      defaultOperation: 'answer_generation',
    });

    await expect(
      provider.generate({
        instructions: 'sys',
        input: 'hi',
        maxOutputTokens: 16,
      }),
    ).rejects.toMatchObject({ category: 'timeout' });
    expect(inner.requests).toHaveLength(1);
  });

  it('does not fallback after partial stream output', async () => {
    const inner = new FakeTextModelProvider('factory-model');
    let deltas = 0;
    inner.generateStream = async (request, handlers) => {
      inner.requests.push(request);
      handlers?.onDelta?.('partial');
      deltas += 1;
      throw createAiProviderError('timeout');
    };
    const provider = createRoutedTextModelProvider({
      provider: inner,
      router: createRouter(),
      defaultOperation: 'answer_generation',
    });

    await expect(
      provider.generateStream!(
        {
          instructions: 'sys',
          input: 'hi',
          maxOutputTokens: 16,
        },
        { onDelta: () => undefined },
      ),
    ).rejects.toMatchObject({ category: 'timeout' });
    expect(deltas).toBe(1);
    expect(inner.requests).toHaveLength(1);
  });
});
