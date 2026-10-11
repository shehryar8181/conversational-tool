import { describe, expect, it } from 'vitest';

import { buildActiveTranscriptionDisplay } from './active-transcription-display.js';

describe('buildActiveTranscriptionDisplay', () => {
  it('keeps earlier finalized clauses when a live partial continues the turn', () => {
    const text = buildActiveTranscriptionDisplay({
      segments: [
        { text: 'How would you design distributed locking' },
        { text: 'with Redis for payment retries,' },
      ],
      partialText: 'and what happens if one payment times out?',
    });
    expect(text).toContain('How would you design distributed locking');
    expect(text).toContain('with Redis for payment retries');
    expect(text).toContain('and what happens if one payment times out?');
  });

  it('shows only the current turn after a display boundary', () => {
    const text = buildActiveTranscriptionDisplay({
      segments: [
        { text: 'What is HTTP?' },
        { text: 'How do retries interact with idempotency keys?' },
      ],
      partialText: null,
      turnStartSegmentIndex: 1,
    });
    expect(text).toBe('How do retries interact with idempotency keys?');
    expect(text).not.toContain('What is HTTP?');
  });

  it('does not mutate segment contents when building display text', () => {
    const segments = [{ text: 'Prefix clause' }, { text: 'Suffix clause' }];
    const before = segments.map((segment) => segment.text);
    buildActiveTranscriptionDisplay({ segments, partialText: 'live' });
    expect(segments.map((segment) => segment.text)).toEqual(before);
  });
});
