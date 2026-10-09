import { describe, expect, it } from 'vitest';

import type { LiveTranscriptionProvider, TextModelProvider } from './index.js';
import {
  FakeLiveTranscriptionProvider,
  FakeTextModelProvider,
  TEXT_PROVIDER_IDS,
} from './index.js';

describe('@project/ai', () => {
  it('exports a provider-neutral text model boundary', async () => {
    const provider: TextModelProvider = new FakeTextModelProvider();
    expect(TEXT_PROVIDER_IDS).toContain('openai');
    expect(provider.id).toBe('openai');
    const result = await provider.generate({
      instructions: 'sys',
      input: 'user',
      maxOutputTokens: 16,
    });
    expect(result.provider).toBe('openai');
    expect(typeof result.text).toBe('string');
  });

  it('exports a live transcription provider boundary', async () => {
    const provider: LiveTranscriptionProvider = new FakeLiveTranscriptionProvider();
    expect(provider.id).toBe('openai-realtime');
    const session = await provider.createSession({
      model: 'gpt-4o-mini-transcribe',
      onEvent: () => undefined,
    });
    await session.close();
  });
});
