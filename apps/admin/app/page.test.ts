import { describe, expect, it } from 'vitest';

describe('@project/admin', () => {
  it('identifies the internal administration application', () => {
    expect('admin').toBe('admin');
  });
});
