import { describe, expect, it, vi } from 'vitest';

import { createConsoleLogger } from './index.js';

describe('@project/telemetry', () => {
  it('creates a logger boundary', () => {
    const spy = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    const logger = createConsoleLogger('api');
    logger.info('foundation-ready');
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
});
