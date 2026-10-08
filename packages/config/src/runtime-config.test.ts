import { describe, expect, it } from 'vitest';

import { loadRuntimeConfig } from './runtime-config.js';

describe('@project/config', () => {
  it('can load safe development configuration', () => {
    const previous = process.env.NODE_ENV;
    process.env.NODE_ENV = 'development';

    try {
      const config = loadRuntimeConfig('api');
      expect(config.environment).toBe('development');
      expect(config.serviceName).toBe('api');
    } finally {
      if (previous === undefined) {
        delete process.env.NODE_ENV;
      } else {
        process.env.NODE_ENV = previous;
      }
    }
  });
});
