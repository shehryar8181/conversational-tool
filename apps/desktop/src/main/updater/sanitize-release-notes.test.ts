import { describe, expect, it } from 'vitest';

import { sanitizeReleaseNotes } from './sanitize-release-notes.js';

describe('sanitizeReleaseNotes', () => {
  it('strips HTML tags and returns plain text', () => {
    expect(sanitizeReleaseNotes('<script>alert(1)</script>Fixed crash')).toBe('alert(1)Fixed crash');
  });

  it('returns null for empty content', () => {
    expect(sanitizeReleaseNotes('   ')).toBeNull();
    expect(sanitizeReleaseNotes(null)).toBeNull();
  });

  it('joins array release note objects', () => {
    expect(sanitizeReleaseNotes([{ note: 'One' }, { note: 'Two' }])).toBe('One\nTwo');
  });
});
