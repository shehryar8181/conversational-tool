import { describe, expect, it, vi } from 'vitest';

import { drainPendingSends } from './drain-pending-sends.js';

describe('drainPendingSends', () => {
  it('waits for outstanding audio sends before resolving', async () => {
    let resolveSlow: (() => void) | undefined;
    const slow = new Promise<void>((resolve) => {
      resolveSlow = resolve;
    });
    const order: string[] = [];

    const drainPromise = drainPendingSends([
      Promise.resolve('fast').then(() => {
        order.push('fast');
      }),
      slow.then(() => {
        order.push('slow');
      }),
    ]).then(() => {
      order.push('drained');
    });

    await Promise.resolve();
    expect(order).toEqual(['fast']);
    resolveSlow?.();
    await drainPromise;
    expect(order).toEqual(['fast', 'slow', 'drained']);
  });

  it('does not reject when a pending send fails', async () => {
    await expect(
      drainPendingSends([Promise.reject(new Error('ipc-failed')), Promise.resolve('ok')]),
    ).resolves.toBeUndefined();
  });

  it('returns immediately for an empty queue', async () => {
    const spy = vi.fn();
    await drainPendingSends([]);
    spy();
    expect(spy).toHaveBeenCalledOnce();
  });
});
