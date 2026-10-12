import { describe, expect, it } from 'vitest';

import { ApiError } from '../../errors/api-error.js';
import { FeatureFlagService } from './feature-flag-service.js';

describe('FeatureFlagService', () => {
  it('requireEnabled throws FEATURE_DISABLED without admitting further work', () => {
    const service = new FeatureFlagService({
      overrides: { screen_vision: { enabled: false } },
    });
    expect(() => service.requireEnabled('screen_vision', { userId: 'u1' })).toThrow(ApiError);
    try {
      service.requireEnabled('screen_vision', { userId: 'u1' });
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect((error as ApiError).code).toBe('FEATURE_DISABLED');
    }
  });

  it('lists only client-visible flags', () => {
    const service = new FeatureFlagService({ overrides: {} });
    const listed = service.listClientVisible({ userId: 'u1' });
    expect(listed.every((entry) => typeof entry.enabled === 'boolean')).toBe(true);
    expect(listed.map((entry) => entry.key).sort()).toEqual([
      'language_barrier',
      'resume_ai_analysis',
      'screen_vision',
    ]);
  });
});
