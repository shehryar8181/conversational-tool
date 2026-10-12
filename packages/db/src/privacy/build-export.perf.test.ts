import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Deterministic M53 regression: privacy export must batch turn loads
 * instead of awaiting one query per session (N+1).
 */
describe('privacy export turn batching (M53)', () => {
  it('uses a single inArray turn query rather than a per-session loop', () => {
    const sourcePath = fileURLToPath(new URL('./build-export.ts', import.meta.url));
    const source = readFileSync(sourcePath, 'utf8');
    expect(source).toContain('inArray(conversationTurns.sessionId, sessionIds)');
    expect(source).not.toMatch(
      /for\s*\(\s*const\s+session\s+of\s+sessions\s*\)[\s\S]{0,400}conversationTurns/,
    );
  });
});
