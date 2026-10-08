import { describe, expect, it } from 'vitest';

import type { AiProvider } from './index.js';

describe('@project/ai', () => {
  it('exports AI provider boundary types', () => {
    const provider: AiProvider = {
      id: 'custom',
      complete: async () => ({ provider: 'custom', content: '' }),
    };
    expect(provider.id).toBe('custom');
  });
});
