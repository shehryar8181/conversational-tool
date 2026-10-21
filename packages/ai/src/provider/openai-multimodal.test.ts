import { describe, expect, it, vi } from 'vitest';

import { isAiProviderError } from './errors.js';
import {
  createOpenAiTextProvider,
  mapResponsesInput,
  validateTextGenerationInput,
  validateTextGenerationRequest,
} from './openai-text-provider.js';

describe('multimodal text generation input', () => {
  it('accepts text-only strings for backward compatibility', () => {
    expect(() => validateTextGenerationInput('hello')).not.toThrow();
    expect(() =>
      validateTextGenerationRequest({
        instructions: 'sys',
        input: 'hello',
        maxOutputTokens: 50,
      }),
    ).not.toThrow();
  });

  it('accepts a single PNG image part with text', () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(() =>
      validateTextGenerationInput([
        { type: 'input_text', text: 'Explain this screenshot.' },
        { type: 'input_image', mimeType: 'image/png', data: png },
      ]),
    ).not.toThrow();
  });

  it('rejects empty images and unsupported mime types', () => {
    expect(() =>
      validateTextGenerationInput([
        { type: 'input_text', text: 'x' },
        { type: 'input_image', mimeType: 'image/png', data: new Uint8Array() },
      ]),
    ).toThrow();

    expect(() =>
      validateTextGenerationInput([
        {
          type: 'input_image',
          mimeType: 'image/svg+xml' as 'image/png',
          data: new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]),
        },
      ]),
    ).toThrow();
  });

  it('maps multimodal parts to Responses API image_url data URLs without logging bytes', () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const mapped = mapResponsesInput([
      { type: 'input_text', text: 'Describe the UI.' },
      { type: 'input_image', mimeType: 'image/png', data: png },
    ]);
    expect(Array.isArray(mapped)).toBe(true);
    const content = (mapped as { content: { type: string; image_url?: string }[] }[])[0]!.content;
    expect(content[0]).toEqual({ type: 'input_text', text: 'Describe the UI.' });
    expect(content[1]?.type).toBe('input_image');
    expect(content[1]?.image_url).toMatch(/^data:image\/png;base64,/);
    expect(content[1]).toMatchObject({ detail: 'high' });
  });

  it('preserves explicit image detail when provided', () => {
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const mapped = mapResponsesInput([
      { type: 'input_text', text: 'x' },
      { type: 'input_image', mimeType: 'image/png', data: pngBytes, detail: 'auto' },
    ]);
    const content = (mapped as { content: { detail?: string }[] }[])[0]!.content;
    expect(content[1]?.detail).toBe('auto');
  });

  it('sends multimodal input through the OpenAI adapter', async () => {
    const create = vi.fn(async (params: { input: unknown }) => {
      expect(typeof params.input).not.toBe('string');
      return {
        id: 'resp_vision',
        status: 'completed',
        model: 'gpt-4.1-mini',
        output_text: '{"answerText":"A settings dialog.","requiresPersonalization":false}',
      };
    });

    const provider = createOpenAiTextProvider({
      apiKey: 'test-key',
      model: 'gpt-4.1-mini',
      requestTimeoutMs: 5_000,
      client: { responses: { create } } as never,
    });

    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const result = await provider.generate({
      instructions: 'Explain screenshots.',
      input: [
        { type: 'input_text', text: 'What is shown?' },
        { type: 'input_image', mimeType: 'image/png', data: png },
      ],
      maxOutputTokens: 100,
    });

    expect(result.status).toBe('completed');
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('keeps string input as a string for text-only requests', async () => {
    const create = vi.fn(async (params: { input: unknown }) => {
      expect(params.input).toBe('ping');
      return {
        id: 'resp_text',
        status: 'completed',
        model: 'gpt-4.1-nano',
        output_text: '{"ok":true}',
      };
    });

    const provider = createOpenAiTextProvider({
      apiKey: 'test-key',
      model: 'gpt-4.1-nano',
      requestTimeoutMs: 5_000,
      client: { responses: { create } } as never,
    });

    await provider.generate({
      instructions: 'sys',
      input: 'ping',
      maxOutputTokens: 20,
    });
    expect(isAiProviderError(null)).toBe(false);
  });
});
