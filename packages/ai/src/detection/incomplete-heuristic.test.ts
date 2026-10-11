import { describe, expect, it } from 'vitest';

import { looksLikeIncompleteUtterance } from './incomplete-heuristic.js';

describe('looksLikeIncompleteUtterance', () => {
  it('flags dangling conjunctions and unfinished clauses', () => {
    expect(looksLikeIncompleteUtterance('What would happen if')).toBe(true);
    expect(looksLikeIncompleteUtterance('What would happen to the rest of the batch if')).toBe(
      true,
    );
    expect(looksLikeIncompleteUtterance('Tell me about authentication and')).toBe(true);
    expect(looksLikeIncompleteUtterance('How does')).toBe(true);
  });

  it('does not treat finished questions as incomplete solely because of punctuation', () => {
    expect(
      looksLikeIncompleteUtterance(
        'Could you explain how Promise.all handles failures when one payment request times out?',
      ),
    ).toBe(false);
    expect(
      looksLikeIncompleteUtterance(
        'how does promise all handle failures when one payment request times out',
      ),
    ).toBe(false);
  });
});
