import { describe, expect, it } from 'vitest';

import { FakeAnswerEngine, createAssistanceError } from '@project/ai';
import type { AssistanceConfig } from '@project/config';

import { ScreenVisionService } from './screen-vision-service.js';

function testConfig(overrides: Partial<AssistanceConfig> = {}): AssistanceConfig {
  return {
    enabled: true,
    textProvider: 'openai',
    openaiApiKey: 'test-key',
    model: 'gpt-4.1-nano',
    visionModel: 'gpt-4.1-nano',
    requestTimeoutMs: 20_000,
    maxOutputTokens: 1_200,
    maxContextSegments: 12,
    maxSegmentChars: 1_500,
    maxSuggestionChars: 4_000,
    autoDebounceMs: 50,
    autoCooldownMs: 250,
    continuationWindowMs: 3_500,
    maxGenerationsPerWindow: 20,
    generationWindowMs: 60_000,
    maxConcurrentPerStream: 1,
    maxGlobalConcurrent: 20,
    ...overrides,
  };
}

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

function baseBody(overrides: Partial<{ imageBase64: string; width: number; height: number }> = {}) {
  return {
    requestId: '22222222-2222-4222-8222-222222222222',
    captureId: '33333333-3333-4333-8333-333333333333',
    imageBase64: PNG_MAGIC.toString('base64'),
    mimeType: 'image/png' as const,
    width: 8,
    height: 8,
    purpose: 'understand' as const,
    ...overrides,
  };
}

describe('ScreenVisionService (Phase 4 adversarial)', () => {
  it('rejects malformed non-PNG image bytes without calling the answer engine', async () => {
    const engine = new FakeAnswerEngine();
    const service = new ScreenVisionService({
      config: testConfig(),
      answerEngine: engine,
      userId: '11111111-1111-4111-8111-111111111111',
    });

    await expect(
      service.understand(
        baseBody({ imageBase64: Buffer.from('not-a-png').toString('base64'), width: 100, height: 100 }),
      ),
    ).rejects.toMatchObject({ code: 'ASSISTANCE_INVALID_SETTINGS' });

    expect(engine.lastRequest).toBeNull();
  });

  it('rejects empty / undersized image payloads', async () => {
    const engine = new FakeAnswerEngine();
    const service = new ScreenVisionService({
      config: testConfig(),
      answerEngine: engine,
    });

    await expect(
      service.understand(
        baseBody({
          imageBase64: Buffer.from([0x89, 0x50]).toString('base64'),
          width: 1,
          height: 1,
        }),
      ),
    ).rejects.toMatchObject({ code: 'ASSISTANCE_INVALID_SETTINGS' });
  });

  it('honors abortSignal before the injected engine returns', async () => {
    const engine = new FakeAnswerEngine();
    engine.delayMs = 200;
    const service = new ScreenVisionService({
      config: testConfig(),
      answerEngine: engine,
    });

    const controller = new AbortController();
    const pending = service.understand(baseBody(), { abortSignal: controller.signal });

    controller.abort();

    await expect(pending).rejects.toMatchObject({ code: 'ASSISTANCE_CANCELLED' });
  });

  it('surfaces empty completed answers as invalid model output', async () => {
    const engine = new FakeAnswerEngine();
    engine.failWith = createAssistanceError('ASSISTANCE_INVALID_MODEL_OUTPUT', 'invalid_output');
    const service = new ScreenVisionService({
      config: testConfig(),
      answerEngine: engine,
    });

    await expect(service.understand(baseBody())).rejects.toMatchObject({
      code: 'ASSISTANCE_INVALID_MODEL_OUTPUT',
    });
  });
});
