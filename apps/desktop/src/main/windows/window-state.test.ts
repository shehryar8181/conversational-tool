import { describe, expect, it } from 'vitest';

import { getDefaultPersistedSettings } from './window-state.js';
import { WINDOW_DEFAULTS } from './window-config.js';

describe('window state defaults', () => {
  it('starts with validated positive default dimensions', () => {
    expect(WINDOW_DEFAULTS.width).toBeGreaterThan(0);
    expect(WINDOW_DEFAULTS.height).toBeGreaterThan(0);
    expect(WINDOW_DEFAULTS.minWidth).toBeGreaterThan(0);
    expect(WINDOW_DEFAULTS.minHeight).toBeGreaterThan(0);
    expect(WINDOW_DEFAULTS.width).toBeGreaterThanOrEqual(WINDOW_DEFAULTS.minWidth);
    expect(WINDOW_DEFAULTS.height).toBeGreaterThanOrEqual(WINDOW_DEFAULTS.minHeight);
  });

  it('defaults always-on-top from central configuration', () => {
    expect(getDefaultPersistedSettings()).toEqual({
      alwaysOnTop: WINDOW_DEFAULTS.alwaysOnTop,
      bounds: null,
    });
  });
});
