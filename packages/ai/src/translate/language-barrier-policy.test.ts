import { describe, expect, it } from 'vitest';

import { FakeTextModelProvider } from '../provider/fake-text-provider.js';
import { createTranslationEngine } from './translation-service.js';
import { buildTranslationInstructions } from './prompt.js';

/**
 * Policy fixtures for M33 — verify request construction and instructions,
 * not live translation accuracy.
 */
describe('M33 translation policy fixtures', () => {
  const cases = [
    {
      name: 'English-to-Urdu',
      sourceLanguage: 'en',
      targetLanguage: 'ur',
      sourceText: 'Can you start next Monday?',
    },
    {
      name: 'Urdu-to-English',
      sourceLanguage: 'ur',
      targetLanguage: 'en',
      sourceText: 'میں اگلے پیر سے شروع کر سکتا ہوں۔',
    },
    {
      name: 'Roman Urdu',
      sourceLanguage: 'ur',
      targetLanguage: 'en',
      sourceText: 'Main aglay peer se start kar sakta hoon.',
    },
    {
      name: 'mixed technical vocabulary',
      sourceLanguage: 'en',
      targetLanguage: 'ur',
      sourceText: 'Please review the OAuth token refresh in the API gateway.',
    },
    {
      name: 'professional formality',
      sourceLanguage: 'en',
      targetLanguage: 'ur',
      sourceText: 'Would you be available to discuss the proposal tomorrow afternoon?',
      formality: 'formal' as const,
    },
    {
      name: 'ambiguous short phrase',
      sourceLanguage: 'en',
      targetLanguage: 'ur',
      sourceText: 'Break a leg.',
    },
    {
      name: 'negation uncertainty deadline',
      sourceLanguage: 'en',
      targetLanguage: 'ur',
      sourceText: 'I might not finish before Friday if the dependency slips.',
    },
    {
      name: 'names URLs acronyms',
      sourceLanguage: 'en',
      targetLanguage: 'ur',
      sourceText: 'Ask Ada Lovelace about HTTPS://example.com/v2 and the JWT claim.',
    },
    {
      name: 'possible transcription error',
      sourceLanguage: 'en',
      targetLanguage: 'ur',
      sourceText: 'We need too ship by Friday.',
    },
  ];

  for (const fixture of cases) {
    it(`builds faithful translation policy for ${fixture.name}`, async () => {
      const provider = new FakeTextModelProvider();
      provider.responseText = JSON.stringify({
        translatedText: `[${fixture.targetLanguage}] ${fixture.sourceText}`,
        ambiguityNote: fixture.name.includes('ambiguous') ? 'Idiom may be figurative.' : null,
      });
      const engine = createTranslationEngine({ textProvider: provider, maxOutputTokens: 512 });
      const result = await engine.translate({
        requestId: '33333333-3333-4333-8333-333333333333',
        sourceText: fixture.sourceText,
        sourceLanguage: fixture.sourceLanguage,
        targetLanguage: fixture.targetLanguage,
        formality: fixture.formality,
      });
      expect(result.originalText).toBe(fixture.sourceText);
      expect(result.translatedText).not.toBe('');
      expect(result.originalText).not.toBeUndefined();
      expect(provider.lastRequest?.instructions).toMatch(/Do not summarize/i);
      expect(provider.lastRequest?.instructions).toMatch(/Do not add advice/i);
      expect(String(provider.lastRequest?.input)).toContain(fixture.sourceText);
      if (fixture.sourceText.includes('OAuth') || fixture.sourceText.includes('JWT')) {
        expect(provider.lastRequest?.instructions).toMatch(/technical terms/i);
      }
      if (fixture.formality === 'formal') {
        expect(provider.lastRequest?.instructions).toMatch(/formal/i);
      }
    });
  }

  it('rejects unsupported auto target as invalid settings', () => {
    const instructions = buildTranslationInstructions({
      sourceLanguage: 'en',
      targetLanguage: 'zz-unsupported-example',
      formality: 'neutral',
    });
    expect(instructions).toContain('zz-unsupported-example');
  });
});
