import { describe, expect, it } from 'vitest';

import { parseTranscriptionUsage } from './openai-realtime-transcription.js';

describe('parseTranscriptionUsage', () => {
  it('maps token usage from completed events', () => {
    expect(
      parseTranscriptionUsage({
        type: 'tokens',
        total_tokens: 26,
        input_tokens: 17,
        output_tokens: 9,
      }),
    ).toEqual({
      type: 'tokens',
      inputTokens: 17,
      outputTokens: 9,
      totalTokens: 26,
    });
  });

  it('maps duration usage without inventing tokens', () => {
    expect(
      parseTranscriptionUsage({
        type: 'duration',
        seconds: 1.25,
      }),
    ).toEqual({
      type: 'duration',
      audioDurationMs: 1250,
    });
  });

  it('returns undefined when usage is missing or malformed', () => {
    expect(parseTranscriptionUsage(undefined)).toBeUndefined();
    expect(parseTranscriptionUsage({ type: 'tokens' })).toBeUndefined();
    expect(parseTranscriptionUsage({ type: 'duration', seconds: -1 })).toBeUndefined();
  });
});
