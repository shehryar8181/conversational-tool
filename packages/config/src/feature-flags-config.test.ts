import { afterEach, describe, expect, it } from 'vitest';

import { loadFeatureFlagsConfig } from './feature-flags-config.js';

const ORIGINAL = process.env.FEATURE_FLAGS_OVERRIDES;

afterEach(() => {
  if (ORIGINAL === undefined) {
    delete process.env.FEATURE_FLAGS_OVERRIDES;
  } else {
    process.env.FEATURE_FLAGS_OVERRIDES = ORIGINAL;
  }
});

describe('loadFeatureFlagsConfig', () => {
  it('returns empty overrides when unset', () => {
    delete process.env.FEATURE_FLAGS_OVERRIDES;
    expect(loadFeatureFlagsConfig().overrides).toEqual({});
  });

  it('parses valid overrides', () => {
    process.env.FEATURE_FLAGS_OVERRIDES = JSON.stringify({
      screen_vision: { enabled: false },
    });
    expect(loadFeatureFlagsConfig().overrides.screen_vision).toEqual({ enabled: false });
  });

  it('rejects malformed JSON', () => {
    process.env.FEATURE_FLAGS_OVERRIDES = '{not-json';
    expect(() => loadFeatureFlagsConfig()).toThrow(/valid JSON/);
  });

  it('rejects unknown flag keys', () => {
    process.env.FEATURE_FLAGS_OVERRIDES = JSON.stringify({ mystery: { enabled: true } });
    expect(() => loadFeatureFlagsConfig()).toThrow(/invalid/i);
  });
});
