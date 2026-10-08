import { describe, expect, it } from 'vitest';

import { createDatabaseBoundary } from './index.js';

describe('@project/db', () => {
  it('exposes a database boundary without requiring PostgreSQL', async () => {
    const client = createDatabaseBoundary();
    await expect(client.ping()).resolves.toBe('unavailable');
  });
});
