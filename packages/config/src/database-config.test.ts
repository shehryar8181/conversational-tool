import { describe, expect, it } from 'vitest';

import { loadDatabaseConfig } from './database-config.js';

describe('loadDatabaseConfig', () => {
  it('loads safe development configuration', () => {
    const previous = process.env.DATABASE_URL;
    process.env.DATABASE_URL =
      'postgresql://saas_dev:local_dev_only_change_me@localhost:5432/conversational_tool';

    try {
      const config = loadDatabaseConfig();
      expect(config.databaseUrl).toContain('localhost');
      expect(config.logQueries).toBe(false);
    } finally {
      if (previous === undefined) {
        delete process.env.DATABASE_URL;
      } else {
        process.env.DATABASE_URL = previous;
      }
    }
  });

  it('fails without leaking credential-looking content when malformed', () => {
    const previous = process.env.DATABASE_URL;
    process.env.DATABASE_URL = 'mysql://secret-user:secret-pass@localhost/db';

    try {
      expect(() => loadDatabaseConfig()).toThrow(/malformed/i);
    } finally {
      if (previous === undefined) {
        delete process.env.DATABASE_URL;
      } else {
        process.env.DATABASE_URL = previous;
      }
    }
  });
});
