import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import {
  MAX_TURN_SEARCH_SESSION_MATCHES,
  MAX_TURNS_PER_SESSION_DETAIL,
} from './conversation-history-repository.js';

describe('conversation history bounds (M53)', () => {
  it('exports explicit server-side limits', () => {
    expect(MAX_TURNS_PER_SESSION_DETAIL).toBe(500);
    expect(MAX_TURN_SEARCH_SESSION_MATCHES).toBe(500);
  });

  it('applies limit to turn listing and turn-search distinct queries', () => {
    const sourcePath = fileURLToPath(
      new URL('./conversation-history-repository.ts', import.meta.url),
    );
    const source = readFileSync(sourcePath, 'utf8');
    expect(source).toContain('.limit(MAX_TURN_SEARCH_SESSION_MATCHES)');
    expect(source).toContain('.limit(limit)');
    expect(source).toContain('ownershipVerified');
  });
});
