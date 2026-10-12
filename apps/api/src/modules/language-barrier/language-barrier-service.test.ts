import { describe, expect, it } from 'vitest';

import { FakeTranslationEngine } from '@project/ai';
import type { AssistanceConfig } from '@project/config';

import { LanguageBarrierService } from './language-barrier-service.js';

const baseConfig = {
  enabled: true,
  textProvider: 'openai',
  openaiApiKey: 'test-key',
  model: 'gpt-test',
  visionModel: 'gpt-vision',
  requestTimeoutMs: 30_000,
  maxOutputTokens: 512,
} as AssistanceConfig;

describe('LanguageBarrierService', () => {
  it('returns translation without mutating original text', async () => {
    const engine = new FakeTranslationEngine();
    engine.translatedTextOverride = 'ترجمہ';
    const service = new LanguageBarrierService({ config: baseConfig, translationEngine: engine });
    const result = await service.translate({
      requestId: '11111111-1111-4111-8111-111111111111',
      sourceText: 'Hello',
      sourceLanguage: 'en',
      targetLanguage: 'ur',
    });
    expect(result.originalText).toBe('Hello');
    expect(result.translatedText).toBe('ترجمہ');
    expect(engine.lastTranslateRequest?.targetLanguage).toBe('ur');
  });

  it('returns suggested reply distinctly from translation', async () => {
    const engine = new FakeTranslationEngine();
    engine.replyTextOverride = 'Suggested';
    const service = new LanguageBarrierService({ config: baseConfig, translationEngine: engine });
    const result = await service.suggestReply({
      requestId: '22222222-2222-4222-8222-222222222222',
      originalUtterance: 'How are you?',
      translatedUtterance: 'آپ کیسے ہیں؟',
      userInstruction: 'Suggest a polite reply.',
      replyLanguage: 'en',
      explanationLanguage: 'ur',
    });
    expect(result.replyText).toBe('Suggested');
    expect(engine.lastSuggestRequest?.userInstruction).toBe('Suggest a polite reply.');
  });
});
