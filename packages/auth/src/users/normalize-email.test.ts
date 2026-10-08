import { describe, expect, it } from 'vitest';

import { normalizeEmail } from './normalize-email.js';

describe('normalizeEmail', () => {
  it('trims and lowercases without provider-specific transforms', () => {
    expect(normalizeEmail(' User@Example.com ')).toBe('user@example.com');
    expect(normalizeEmail('a.b+tag@Example.COM')).toBe('a.b+tag@example.com');
  });
});
