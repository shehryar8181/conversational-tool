import { describe, expect, it } from 'vitest';

import { startWorker } from './worker.js';

describe('worker', () => {
  it('starts without crashing', () => {
    const handle = startWorker();
    expect(typeof handle.stop).toBe('function');
    handle.stop();
  });
});
