import { describe, expect, it } from 'vitest';

import { ModelCatalog } from './catalog.js';
import { shouldAttemptFallback } from './fallback.js';
import { getDefaultRoutingPolicy, validateRoutingPolicy } from './policy.js';
import { ModelRouter, ModelRoutingError } from './router.js';

function seedCatalog() {
  return ModelCatalog.fromSeed({
    textModel: 'gpt-4.1-nano',
    visionModel: 'gpt-4.1',
    transcriptionModel: 'gpt-live-transcribe',
  });
}

describe('ModelRouter', () => {
  it('preserves source-controlled defaults', () => {
    const router = new ModelRouter({ catalog: seedCatalog() });
    const decision = router.resolve({ operation: 'answer_generation' });
    expect(decision.selected.internalModelId).toBe('openai.text.default');
    expect(decision.selected.providerFacingId).toBe('gpt-4.1-nano');
    expect(decision.policy.source).toBe('default');
  });

  it('selects vision model for image-capable operations', () => {
    const router = new ModelRouter({ catalog: seedCatalog() });
    const decision = router.resolve({ operation: 'vision_understanding' });
    expect(decision.selected.internalModelId).toBe('openai.vision.default');
    expect(decision.selected.capabilities.imageInput).toBe(true);
  });

  it('rejects unknown operations', () => {
    const router = new ModelRouter({ catalog: seedCatalog() });
    expect(() => router.resolve({ operation: 'totally_fake' })).toThrow(ModelRoutingError);
  });

  it('applies validated overrides with ordered fallbacks', () => {
    const catalog = seedCatalog();
    const override = validateRoutingPolicy(catalog, {
      operation: 'answer_generation',
      primaryModelId: 'openai.text.default',
      fallbackModelIds: ['openai.vision.default'],
      allowFallback: true,
      revision: 2,
    });
    const router = new ModelRouter({
      catalog,
      overrides: new Map([['answer_generation', override]]),
    });
    const decision = router.resolve({ operation: 'answer_generation' });
    expect(decision.policy.source).toBe('override');
    expect(decision.policy.revision).toBe(2);
    expect(decision.fallbacks.map((item) => item.internalModelId)).toEqual([
      'openai.vision.default',
    ]);
  });

  it('rejects incompatible routing overrides before activation', () => {
    const catalog = seedCatalog();
    expect(() =>
      validateRoutingPolicy(catalog, {
        operation: 'vision_understanding',
        primaryModelId: 'openai.text.default',
        fallbackModelIds: [],
        allowFallback: true,
      }),
    ).toThrow(/incompatible/i);
  });

  it('restores defaults when override is removed', () => {
    const catalog = seedCatalog();
    const override = validateRoutingPolicy(catalog, {
      operation: 'translation',
      primaryModelId: 'openai.vision.default',
      fallbackModelIds: [],
      allowFallback: false,
      revision: 1,
    });
    const router = new ModelRouter({
      catalog,
      overrides: new Map([['translation', override]]),
    });
    expect(router.resolve({ operation: 'translation' }).selected.internalModelId).toBe(
      'openai.vision.default',
    );
    router.setOverrides(new Map());
    expect(router.resolve({ operation: 'translation' }).policy).toEqual(
      getDefaultRoutingPolicy('translation'),
    );
  });

  it('filters incompatible fallbacks at resolve time for extra requirements', () => {
    const catalog = seedCatalog();
    const override = validateRoutingPolicy(catalog, {
      operation: 'answer_generation',
      primaryModelId: 'openai.text.default',
      fallbackModelIds: ['openai.vision.default'],
      allowFallback: true,
    });
    const router = new ModelRouter({
      catalog,
      overrides: new Map([['answer_generation', override]]),
    });
    const decision = router.resolve({
      operation: 'answer_generation',
      requirements: { imageInput: true },
    });
    expect(decision.selected.internalModelId).toBe('openai.vision.default');
    expect(decision.fallbacks).toEqual([]);
  });
});

describe('shouldAttemptFallback', () => {
  it('allows only configured retryable categories', () => {
    expect(
      shouldAttemptFallback({
        category: 'rate_limited',
        allowFallback: true,
        remainingCandidates: 1,
        partialOutputEmitted: false,
        cancelled: false,
      }).allowed,
    ).toBe(true);
    expect(
      shouldAttemptFallback({
        category: 'authentication_failed',
        allowFallback: true,
        remainingCandidates: 1,
        partialOutputEmitted: false,
        cancelled: false,
      }).allowed,
    ).toBe(false);
    expect(
      shouldAttemptFallback({
        category: 'timeout',
        allowFallback: true,
        remainingCandidates: 1,
        partialOutputEmitted: true,
        cancelled: false,
      }).reason,
    ).toBe('partial_output_emitted');
  });

  it('does not fallback on timeout (uncertain provider outcome)', () => {
    expect(
      shouldAttemptFallback({
        category: 'timeout',
        allowFallback: true,
        remainingCandidates: 1,
        partialOutputEmitted: false,
        cancelled: false,
      }),
    ).toEqual({ allowed: false, reason: 'not_retryable_category' });
  });
});
