import { ModelCatalog } from '@project/models';
import { describe, expect, it } from 'vitest';

import { ModelRoutingService } from './model-routing-service.js';

describe('ModelRoutingService defaults', () => {
  it('preserves env-backed catalog identifiers without DB overrides', () => {
    const catalog = ModelCatalog.fromSeed({
      textModel: 'gpt-4.1-nano',
      visionModel: 'gpt-4.1',
      transcriptionModel: 'gpt-live-transcribe',
    });
    expect(catalog.require('openai.text.default').providerFacingId).toBe('gpt-4.1-nano');
    expect(catalog.require('openai.vision.default').capabilities.imageInput).toBe(true);
  });
});

describe('ModelRoutingService policy listing shape', () => {
  it('lists one policy per registered operation from defaults', () => {
    const service = new ModelRoutingService({
      db: {
        select: () => ({
          from: async () => [],
        }),
      } as never,
      logger: {
        info: () => undefined,
        warn: () => undefined,
        error: () => undefined,
        debug: () => undefined,
      } as never,
      textModel: 'gpt-4.1-nano',
      visionModel: 'gpt-4.1',
      transcriptionModel: 'gpt-live-transcribe',
    });

    const policies = service.listPolicies();
    expect(policies.length).toBe(9);
    expect(policies.every((policy) => policy.source === 'default')).toBe(true);
    expect(
      policies.find((policy) => policy.operation === 'answer_generation')?.primaryModelId,
    ).toBe('openai.text.default');
    expect(
      policies.find((policy) => policy.operation === 'vision_understanding')?.primaryModelId,
    ).toBe('openai.vision.default');
  });
});
