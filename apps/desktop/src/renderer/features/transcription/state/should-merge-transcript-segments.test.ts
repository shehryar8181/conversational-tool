import { describe, expect, it } from 'vitest';

import { shouldMergeTranscriptSegments } from './use-desktop-transcription.js';

describe('shouldMergeTranscriptSegments', () => {
  it('merges identical and extended revisions', () => {
    expect(shouldMergeTranscriptSegments('What is', 'What is JavaScript?')).toBe(true);
    expect(shouldMergeTranscriptSegments('What is JavaScript?', 'What is')).toBe(true);
    expect(shouldMergeTranscriptSegments('hello', 'hello')).toBe(true);
  });

  it('does not merge distinct utterances', () => {
    expect(shouldMergeTranscriptSegments('What is JavaScript?', 'What is TypeScript?')).toBe(false);
    expect(shouldMergeTranscriptSegments('The weather is nice.', 'What is JavaScript?')).toBe(
      false,
    );
  });
});
