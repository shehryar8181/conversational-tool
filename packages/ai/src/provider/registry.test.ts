import { describe, expect, it, vi } from 'vitest';

import { isAiProviderError } from './errors.js';
import { createTextModelProvider, isSupportedTextProviderId } from './registry.js';

describe('createTextModelProvider', () => {
  it('supports openai', () => {
    expect(isSupportedTextProviderId('openai')).toBe(true);
    expect(isSupportedTextProviderId('gemini')).toBe(false);
  });

  it('constructs the openai text adapter', () => {
    const provider = createTextModelProvider({
      provider: 'openai',
      apiKey: 'test-key',
      model: 'gpt-4.1-nano',
      requestTimeoutMs: 1000,
      client: { responses: { create: vi.fn() } } as never,
    });
    expect(provider.id).toBe('openai');
  });

  it('fails clearly for missing credentials', () => {
    try {
      createTextModelProvider({
        provider: 'openai',
        apiKey: '',
        model: 'gpt-4.1-nano',
        requestTimeoutMs: 1000,
      });
      expect.fail('expected throw');
    } catch (error) {
      expect(isAiProviderError(error)).toBe(true);
      expect((error as { category: string }).category).toBe('missing_configuration');
    }
  });

  it('does not silently substitute an unsupported provider id', () => {
    expect(() =>
      createTextModelProvider({
        provider: 'gemini' as never,
        apiKey: 'test-key',
        model: 'gpt-4.1-nano',
        requestTimeoutMs: 1000,
      }),
    ).toThrow(/configured|invalid|unsupported|AI provider/i);
  });
});
