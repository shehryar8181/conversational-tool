import { afterEach, describe, expect, it } from 'vitest';

import { loadAssistanceConfig } from './assistance-config.js';

const KEYS = [
  'ASSISTANCE_ENABLED',
  'AI_TEXT_PROVIDER',
  'OPENAI_API_KEY',
  'OPENAI_MODEL',
  'OPENAI_VISION_MODEL',
  'ASSISTANCE_REQUEST_TIMEOUT_MS',
  'ASSISTANCE_MAX_OUTPUT_TOKENS',
] as const;

describe('loadAssistanceConfig', () => {
  afterEach(() => {
    for (const key of KEYS) {
      delete process.env[key];
    }
  });

  it('defaults to gpt-4.1-nano and enabled without requiring a key', () => {
    const config = loadAssistanceConfig();
    expect(config.enabled).toBe(true);
    expect(config.textProvider).toBe('openai');
    expect(config.model).toBe('gpt-4.1-nano');
    expect(config.visionModel).toBe('gpt-4.1-nano');
    expect(config.openaiApiKey).toBeNull();
    expect(config.maxConcurrentPerStream).toBe(1);
    expect(config.autoDebounceMs).toBe(50);
    expect(config.autoCooldownMs).toBe(250);
    expect(config.continuationWindowMs).toBe(3_500);
    expect(config.maxOutputTokens).toBe(1_200);
    expect(config.maxSuggestionChars).toBe(4_000);
  });

  it('reads OPENAI_MODEL separately from transcription defaults', () => {
    process.env.OPENAI_API_KEY = 'test-key';
    process.env.OPENAI_MODEL = 'gpt-4.1-mini';
    const config = loadAssistanceConfig();
    expect(config.openaiApiKey).toBe('test-key');
    expect(config.model).toBe('gpt-4.1-mini');
    expect(config.visionModel).toBe('gpt-4.1-mini');
  });

  it('allows OPENAI_VISION_MODEL to override the vision model', () => {
    process.env.OPENAI_MODEL = 'gpt-4.1-nano';
    process.env.OPENAI_VISION_MODEL = 'gpt-4.1-mini';
    const config = loadAssistanceConfig();
    expect(config.model).toBe('gpt-4.1-nano');
    expect(config.visionModel).toBe('gpt-4.1-mini');
  });

  it('rejects unsupported AI_TEXT_PROVIDER without silent fallback', () => {
    process.env.AI_TEXT_PROVIDER = 'gemini';
    expect(() => loadAssistanceConfig()).toThrow(/AI_TEXT_PROVIDER is unsupported/);
  });
});
