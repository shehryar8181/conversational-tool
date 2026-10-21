import { describe, expect, it } from 'vitest';

import { ModelCatalog, buildModelCatalog } from './catalog.js';
import { modelSatisfiesRequirements } from './capabilities.js';

describe('ModelCatalog', () => {
  it('builds unique catalog entries from env-backed seeds', () => {
    const catalog = ModelCatalog.fromSeed({
      textModel: 'gpt-4.1-nano',
      visionModel: 'gpt-4.1',
      transcriptionModel: 'gpt-live-transcribe',
    });

    const ids = catalog.list().map((entry) => entry.id);
    expect(ids).toEqual([
      'openai.text.default',
      'openai.vision.default',
      'openai.transcription.default',
    ]);
    expect(catalog.require('openai.text.default').providerFacingId).toBe('gpt-4.1-nano');
    expect(catalog.require('openai.vision.default').capabilities.imageInput).toBe(true);
    expect(catalog.require('openai.transcription.default').providerId).toBe('openai-realtime');
  });

  it('rejects empty seed values', () => {
    expect(() =>
      buildModelCatalog({
        textModel: ' ',
        visionModel: 'gpt-4.1',
        transcriptionModel: 'gpt-live-transcribe',
      }),
    ).toThrow(/non-empty/i);
  });

  it('does not treat missing capabilities as compatible', () => {
    const catalog = ModelCatalog.fromSeed({
      textModel: 'gpt-4.1-nano',
      visionModel: 'gpt-4.1',
      transcriptionModel: 'gpt-live-transcribe',
    });
    const text = catalog.require('openai.text.default');
    expect(modelSatisfiesRequirements(text.capabilities, { imageInput: true })).toBe(false);
    expect(modelSatisfiesRequirements(text.capabilities, { textGeneration: true })).toBe(true);
  });

  it('marks shared text/vision provider ids as image-capable on the text catalog entry', () => {
    const catalog = ModelCatalog.fromSeed({
      textModel: 'gpt-4.1-nano',
      visionModel: 'gpt-4.1-nano',
      transcriptionModel: 'gpt-live-transcribe',
    });
    expect(catalog.require('openai.text.default').capabilities.imageInput).toBe(true);
    expect(catalog.require('openai.vision.default').capabilities.imageInput).toBe(true);
  });

  it('serializes without credentials', () => {
    const catalog = ModelCatalog.fromSeed({
      textModel: 'gpt-4.1-nano',
      visionModel: 'gpt-4.1',
      transcriptionModel: 'gpt-live-transcribe',
    });
    const json = JSON.stringify(catalog.toPublicList());
    expect(json).not.toMatch(/api[_-]?key/i);
    expect(json).not.toMatch(/sk-/);
  });
});
