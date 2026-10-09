import { describe, expect, it } from 'vitest';

import type { AiProvider, LiveTranscriptionProvider } from './index.js';
import { FakeLiveTranscriptionProvider } from './index.js';

describe('@project/ai', () => {
  it('exports AI provider boundary types', () => {
    const provider: AiProvider = {
      id: 'custom',
      complete: async () => ({ provider: 'custom', content: '' }),
    };
    expect(provider.id).toBe('custom');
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
