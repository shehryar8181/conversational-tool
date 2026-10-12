import type { FeatureFlagsConfig } from '@project/config';

import { FeatureFlagService } from './feature-flag-service.js';

export function createFeatureFlagService(config: FeatureFlagsConfig): FeatureFlagService {
  return new FeatureFlagService({ overrides: config.overrides });
}
