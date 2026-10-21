import { describe, expect, it } from 'vitest';

import { FakeTextModelProvider } from '../provider/fake-text-provider.js';
import { createAssistanceError } from '../assistance/errors.js';
import { createTranslationEngine, validateTranslationRequest } from './translation-service.js';
import { buildTranslationInstructions, buildSuggestReplyInstructions } from './prompt.js';
import { sameLanguagePrimary } from './language-pair.js';

describe('language-pair helpers', () => {
  it('treats matching primary tags as the same language', () => {
    expect(sameLanguagePrimary('en', 'en-US')).toBe(true);
    expect(sameLanguagePrimary('ur', 'en')).toBe(false);
    expect(sameLanguagePrimary('auto', 'en')).toBe(false);
  });
});

describe('translation policy instructions', () => {
  it('requires faithful translation without advice or summarization', () => {
    const instructions = buildTranslationInstructions({
      sourceLanguage: 'en',
      targetLanguage: 'ur',
      formality: 'neutral',
    });
    expect(instructions).toMatch(/faithful/i);
    expect(instructions).toMatch(/Do not summarize/i);
    expect(instructions).toMatch(/Do not add advice/i);
    expect(instructions).toMatch(/names, URLs, identifiers, and technical terms/i);
    expect(instructions).toMatch(/Target language: ur/);
  });

  it('keeps suggested replies distinct from translations', () => {
    const instructions = buildSuggestReplyInstructions({
      replyLanguage: 'en',
      explanationLanguage: 'ur',
    });
    expect(instructions).toMatch(/NOT a translation/i);
    expect(instructions).toMatch(/Do not invent personal experiences/i);
    expect(instructions).toMatch(/Write replyText in "en"/);
  });
});

describe('createTranslationEngine', () => {
  it('translates finalized source text without mutating the original', async () => {
    const provider = new FakeTextModelProvider();
    provider.responseText = JSON.stringify({
      translatedText: 'آپ کیسے ہیں؟',
      ambiguityNote: null,
    });
    const engine = createTranslationEngine({ textProvider: provider, maxOutputTokens: 512 });
    const source = 'How are you?';
    const result = await engine.translate({
      requestId: '11111111-1111-4111-8111-111111111111',
      sourceText: source,
      sourceLanguage: 'en',
      targetLanguage: 'ur',
    });
    expect(result.originalText).toBe(source);
    expect(result.translatedText).toBe('آپ کیسے ہیں؟');
    expect(result.status).toBe('completed');
    expect(provider.lastRequest?.instructions).toMatch(/faithful/i);
    expect(provider.lastRequest?.input).toContain(source);
  });

  it('skips provider call when source and target share a primary tag', async () => {
    const provider = new FakeTextModelProvider();
    const engine = createTranslationEngine({ textProvider: provider, maxOutputTokens: 512 });
    const result = await engine.translate({
      requestId: '11111111-1111-4111-8111-111111111111',
      sourceText: 'Hello',
      sourceLanguage: 'en',
      targetLanguage: 'en-US',
    });
    expect(result.status).toBe('skipped_same_language');
    expect(result.translatedText).toBe('Hello');
    expect(provider.lastRequest).toBeNull();
  });

  it('rejects missing concrete target language', () => {
    expect(() =>
      validateTranslationRequest({
        requestId: '11111111-1111-4111-8111-111111111111',
        sourceText: 'Hello',
        targetLanguage: 'auto',
      }),
    ).toThrow(/ASSISTANCE_INVALID_SETTINGS|invalid/i);
  });

  it('preserves technical tokens in the translation request input', async () => {
    const provider = new FakeTextModelProvider();
    provider.responseText = JSON.stringify({
      translatedText: 'Deploy the API at https://example.com/v1 using OAuth.',
      ambiguityNote: null,
    });
    const engine = createTranslationEngine({ textProvider: provider, maxOutputTokens: 512 });
    const source = 'Deploy the API at https://example.com/v1 using OAuth.';
    await engine.translate({
      requestId: '11111111-1111-4111-8111-111111111111',
      sourceText: source,
      sourceLanguage: 'en',
      targetLanguage: 'ur',
    });
    expect(String(provider.lastRequest?.input)).toContain('https://example.com/v1');
    expect(String(provider.lastRequest?.input)).toContain('OAuth');
    expect(provider.lastRequest?.instructions).toMatch(/technical terms/i);
  });

  it('handles ambiguous idiom policy without inventing context in instructions', () => {
    const instructions = buildTranslationInstructions({
      sourceLanguage: 'en',
      targetLanguage: 'ur',
      formality: 'neutral',
    });
    expect(instructions).toMatch(/idioms/i);
    expect(instructions).toMatch(/ambiguityNote/i);
    expect(instructions).toMatch(/Do not invent missing context/i);
  });

  it('produces a suggested reply only from an explicit instruction', async () => {
    const provider = new FakeTextModelProvider();
    provider.responseText = JSON.stringify({
      replyText: 'Thank you for the opportunity.',
      explanationText: 'شائستہ جواب',
    });
    const engine = createTranslationEngine({ textProvider: provider, maxOutputTokens: 512 });
    const result = await engine.suggestReply({
      requestId: '22222222-2222-4222-8222-222222222222',
      originalUtterance: 'Tell me about yourself.',
      translatedUtterance: 'اپنے بارے میں بتائیں۔',
      userInstruction: 'Suggest a polite reply.',
      replyLanguage: 'en',
      explanationLanguage: 'ur',
    });
    expect(result.replyText).toBe('Thank you for the opportunity.');
    expect(result.explanationText).toBe('شائستہ جواب');
    expect(provider.lastRequest?.instructions).toMatch(/NOT a translation/i);
  });

  it('maps provider cancellation', async () => {
    const provider = new FakeTextModelProvider();
    const controller = new AbortController();
    controller.abort();
    const engine = createTranslationEngine({ textProvider: provider, maxOutputTokens: 512 });
    await expect(
      engine.translate({
        requestId: '11111111-1111-4111-8111-111111111111',
        sourceText: 'Hello',
        sourceLanguage: 'en',
        targetLanguage: 'ur',
        abortSignal: controller.signal,
      }),
    ).rejects.toMatchObject({ code: 'ASSISTANCE_CANCELLED' });
  });

  it('does not treat a failed translation as a completed result', async () => {
    const provider = new FakeTextModelProvider();
    provider.failWith = createAssistanceError('ASSISTANCE_RATE_LIMITED', 'rate_limited');
    // Fake provider throws AiProviderError normally; force generate to throw assistance error via failWith as Error
    provider.failWith = new Error('quota');
    const engine = createTranslationEngine({ textProvider: provider, maxOutputTokens: 512 });
    await expect(
      engine.translate({
        requestId: '11111111-1111-4111-8111-111111111111',
        sourceText: 'Hello',
        sourceLanguage: 'en',
        targetLanguage: 'ur',
      }),
    ).rejects.toBeTruthy();
  });

  it('preserves Unicode / RTL source text and does not mutate it on failure', async () => {
    const provider = new FakeTextModelProvider();
    provider.failWith = new Error('upstream timeout');
    const engine = createTranslationEngine({ textProvider: provider, maxOutputTokens: 512 });
    const source = 'مرحبا بالعالم — mixed EN/عربي';
    await expect(
      engine.translate({
        requestId: '11111111-1111-4111-8111-111111111111',
        sourceText: source,
        sourceLanguage: 'ar',
        targetLanguage: 'en',
      }),
    ).rejects.toBeTruthy();
    expect(source).toBe('مرحبا بالعالم — mixed EN/عربي');
  });

  it('preserves Unicode scripts on successful translation without inventing empty success', async () => {
    const provider = new FakeTextModelProvider();
    provider.responseText = JSON.stringify({
      translatedText: '你好，世界',
      ambiguityNote: null,
    });
    const engine = createTranslationEngine({ textProvider: provider, maxOutputTokens: 512 });
    const source = 'Hello, world';
    const result = await engine.translate({
      requestId: '11111111-1111-4111-8111-111111111111',
      sourceText: source,
      sourceLanguage: 'en',
      targetLanguage: 'zh',
    });
    expect(result.originalText).toBe(source);
    expect(result.translatedText).toBe('你好，世界');
    expect(result.status).toBe('completed');
  });
});
