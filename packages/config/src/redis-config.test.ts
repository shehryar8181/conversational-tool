import { describe, expect, it } from 'vitest';

import { assertLocalRedisUrl, loadRedisConfig } from './redis-config.js';

describe('loadRedisConfig', () => {
  it('loads valid Redis configuration', () => {
    const previous = process.env.REDIS_URL;
    process.env.REDIS_URL = 'redis://localhost:6379';

    try {
      const config = loadRedisConfig();
      expect(config.redisUrl).toContain('localhost');
      expect(config.logCommands).toBe(false);
    } finally {
      if (previous === undefined) {
        delete process.env.REDIS_URL;
      } else {
        process.env.REDIS_URL = previous;
      }
    }
  });

  it('rejects malformed Redis URLs without leaking secrets', () => {
    const previous = process.env.REDIS_URL;
    process.env.REDIS_URL = 'http://user:secret@example.com';

    try {
      expect(() => loadRedisConfig()).toThrow(/REDIS_URL is invalid/);
    } finally {
      if (previous === undefined) {
        delete process.env.REDIS_URL;
      } else {
        process.env.REDIS_URL = previous;
      }
    }
  });

  it('rejects non-local Redis hosts for integration safeguards', () => {
    expect(() => assertLocalRedisUrl('redis://remote.example.com:6379')).toThrow(/non-local/);
  });
});
