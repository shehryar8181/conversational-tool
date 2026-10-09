import { describe, expect, it } from 'vitest';

import { isTrustedRealtimeOrigin } from './origin-policy.js';

describe('isTrustedRealtimeOrigin', () => {
  const trusted = ['http://localhost:3000', 'http://localhost:5173'];

  it('accepts exact trusted origins', () => {
    expect(isTrustedRealtimeOrigin('http://localhost:5173', trusted)).toBe(true);
    expect(isTrustedRealtimeOrigin('http://localhost:3000/', trusted)).toBe(true);
  });

  it('rejects missing, null, and untrusted origins', () => {
    expect(isTrustedRealtimeOrigin(undefined, trusted)).toBe(false);
    expect(isTrustedRealtimeOrigin('null', trusted)).toBe(false);
    expect(isTrustedRealtimeOrigin('https://evil.example', trusted)).toBe(false);
    expect(isTrustedRealtimeOrigin('file://', trusted)).toBe(false);
  });
});
