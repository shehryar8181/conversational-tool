import { describe, expect, it, vi } from 'vitest';

import { withScreenCaptureTimeout } from './screen-capture-timeout.js';

describe('withScreenCaptureTimeout', () => {
  it('resolves when the operation finishes in time', async () => {
    await expect(withScreenCaptureTimeout(Promise.resolve('ok'), 1_000, 'test')).resolves.toBe(
      'ok',
    );
  });

  it('rejects when the operation exceeds the timeout', async () => {
    vi.useFakeTimers();
    const pending = withScreenCaptureTimeout(
      new Promise(() => {
        // never resolves
      }),
      50,
      'enumeration',
    );
    const assertion = expect(pending).rejects.toThrow(/enumeration timed out/i);
    await vi.advanceTimersByTimeAsync(50);
    await assertion;
    vi.useRealTimers();
  });
});
