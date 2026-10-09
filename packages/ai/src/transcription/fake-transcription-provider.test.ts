import { describe, expect, it } from 'vitest';

import { FakeLiveTranscriptionProvider } from './fake-transcription-provider.js';

describe('FakeLiveTranscriptionProvider', () => {
  it('emits partial then final after the first audio chunk', async () => {
    const provider = new FakeLiveTranscriptionProvider();
    const events: string[] = [];
    const session = await provider.createSession({
      model: 'gpt-4o-mini-transcribe',
      onEvent: (event) => {
        events.push(event.kind);
      },
    });

    session.appendAudio(Buffer.from([0, 1, 2, 3]));
    await new Promise((resolve) => setTimeout(resolve, 30));
    await session.close();

    expect(events).toEqual(['partial', 'final', 'closed']);
  });

  it('fails create when configured', async () => {
    const provider = new FakeLiveTranscriptionProvider();
    provider.failOnCreate = Object.assign(new Error('missing key'), {
      code: 'TRANSCRIPTION_PROVIDER_REJECTED',
      recoverable: false,
    });
    await expect(
      provider.createSession({
        model: 'gpt-4o-mini-transcribe',
        onEvent: () => undefined,
      }),
    ).rejects.toThrow(/missing key/i);
  });
});
