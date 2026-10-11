import { afterEach, describe, expect, it } from 'vitest';

import { loadTranscriptionConfig } from './transcription-config.js';

const ORIGINAL = { ...process.env };

afterEach(() => {
  process.env = { ...ORIGINAL };
});

describe('loadTranscriptionConfig', () => {
  it('loads safe defaults without requiring a key', () => {
    delete process.env.OPENAI_API_KEY;
    delete process.env.TRANSCRIPTION_MODEL;
    const config = loadTranscriptionConfig();
    expect(config.enabled).toBe(true);
    expect(config.openaiApiKey).toBeNull();
    expect(config.model).toBe('gpt-live-transcribe');
    expect(config.maxStreamsPerUser).toBe(1);
    expect(config.commitSilenceMs).toBe(1_000);
  });

  it('rejects model query params on the realtime URL', () => {
    process.env.OPENAI_REALTIME_TRANSCRIPTION_URL =
      'wss://api.openai.com/v1/realtime?intent=transcription&model=gpt-4o-mini-transcribe';
    expect(() => loadTranscriptionConfig()).toThrow(/model query/i);
  });
});
