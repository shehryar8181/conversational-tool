import { describe, expect, it } from 'vitest';

import { healthStatusSchema } from './index.js';

describe('@project/validation', () => {
  it('can be imported successfully', () => {
    const parsed = healthStatusSchema.parse({
      status: 'ok',
      service: 'api',
      environment: 'development',
    });

    expect(parsed.status).toBe('ok');
  });
});
