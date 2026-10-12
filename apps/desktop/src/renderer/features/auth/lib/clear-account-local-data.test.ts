import { afterEach, describe, expect, it } from 'vitest';

import { clearAccountScopedLocalData } from './clear-account-local-data.js';

describe('clearAccountScopedLocalData', () => {
  afterEach(() => {
    localStorage.clear();
  });

  it('removes known account-scoped preference keys', () => {
    localStorage.setItem('desktop.assistance.preferences.v1', '{"x":1}');
    localStorage.setItem('desktop.unrelated', 'keep');
    clearAccountScopedLocalData();
    expect(localStorage.getItem('desktop.assistance.preferences.v1')).toBeNull();
    expect(localStorage.getItem('desktop.unrelated')).toBe('keep');
  });
});
