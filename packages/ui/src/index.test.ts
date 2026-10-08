import { describe, expect, it } from 'vitest';

import { Stack } from './index.js';

describe('@project/ui', () => {
  it('exports presentational UI primitives', () => {
    expect(typeof Stack).toBe('function');
  });
});
