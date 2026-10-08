import { describe, expect, it } from 'vitest';

import type { AuthProvider } from './index.js';

describe('@project/auth', () => {
  it('exports authentication boundary types', () => {
    const provider: AuthProvider = {
      resolveSession: async () => null,
    };
    expect(typeof provider.resolveSession).toBe('function');
  });
});
