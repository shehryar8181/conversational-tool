import { describe, expect, it } from 'vitest';

import {
  canonicalizeLanguageTag,
  extractExplicitResponseLanguageInstruction,
  isRtlLanguageTag,
  isValidInputLanguagePreference,
  isValidOutputLanguagePreference,
  resolveResponseLanguagePolicy,
  toTranscriptionLanguageHint,
} from './language.js';

describe('multilingual language helpers (M32)', () => {
  it('canonicalizes BCP-47 tags and rejects invalid values', () => {
    expect(canonicalizeLanguageTag('EN')).toBe('en');
    expect(canonicalizeLanguageTag('pt-br')).toBe('pt-BR');
    expect(canonicalizeLanguageTag('same')).toBeNull();
    expect(canonicalizeLanguageTag('!!!')).toBeNull();
  });

  it('validates output and input preferences', () => {
    expect(isValidOutputLanguagePreference('same')).toBe(true);
    expect(isValidOutputLanguagePreference('ur')).toBe(true);
    expect(isValidOutputLanguagePreference('Brazilian Portuguese')).toBe(true);
    expect(isValidOutputLanguagePreference('x')).toBe(false);
    expect(isValidInputLanguagePreference('auto')).toBe(true);
    expect(isValidInputLanguagePreference('ar')).toBe(true);
    expect(isValidInputLanguagePreference('same')).toBe(false);
  });

  it('maps input preferences to transcription hints without forcing auto', () => {
    expect(toTranscriptionLanguageHint('auto')).toBeUndefined();
    expect(toTranscriptionLanguageHint('same')).toBeUndefined();
    expect(toTranscriptionLanguageHint('en')).toBe('en');
    expect(toTranscriptionLanguageHint('ur')).toBe('ur');
    expect(toTranscriptionLanguageHint('zh-CN')).toBe('zh');
  });

  it('detects RTL primary tags', () => {
    expect(isRtlLanguageTag('ur')).toBe(true);
    expect(isRtlLanguageTag('ar-EG')).toBe(true);
    expect(isRtlLanguageTag('en')).toBe(false);
  });

  it('extracts explicit per-turn response-language instructions', () => {
    expect(
      extractExplicitResponseLanguageInstruction(
        'Please answer in English even though I asked in Urdu.',
      ),
    ).toBe('en');
    expect(
      extractExplicitResponseLanguageInstruction('Explain this design in Urdu.'),
    ).toBe('ur');
    expect(
      extractExplicitResponseLanguageInstruction('What is a mutex in Redis?'),
    ).toBeNull();
  });

  it('applies response-language precedence without overwriting prefs for one-off instructions', () => {
    const explicit = resolveResponseLanguagePolicy({
      questionText: 'Reply in English: مُٹیکس کیا ہے؟',
      outputLanguagePreference: 'ur',
      detectedInputLanguage: 'ur',
    });
    expect(explicit.outputLanguage).toBe('en');
    expect(explicit.source).toBe('explicit_instruction');
    expect(explicit.isPerTurnOverride).toBe(true);
    expect(explicit.languageHint).toBe('ur');

    const preferred = resolveResponseLanguagePolicy({
      questionText: 'What is Redis?',
      outputLanguagePreference: 'ur',
      detectedInputLanguage: 'en',
    });
    expect(preferred.outputLanguage).toBe('ur');
    expect(preferred.source).toBe('output_preference');
    expect(preferred.isPerTurnOverride).toBe(false);

    const sameWithDetection = resolveResponseLanguagePolicy({
      questionText: 'کیا ہے؟',
      outputLanguagePreference: 'same',
      detectedInputLanguage: 'ur',
    });
    expect(sameWithDetection.outputLanguage).toBe('same');
    expect(sameWithDetection.languageHint).toBe('ur');
    expect(sameWithDetection.source).toBe('detected_input');

    const defaultPolicy = resolveResponseLanguagePolicy({
      questionText: 'Hello',
      outputLanguagePreference: 'same',
    });
    expect(defaultPolicy.source).toBe('default');
    expect(defaultPolicy.languageHint).toBeNull();
  });
});
