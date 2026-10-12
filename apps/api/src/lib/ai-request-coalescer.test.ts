import { describe, expect, it } from 'vitest';

import { aiRequestCoalesceKey, createAiRequestCoalescer } from './ai-request-coalescer.js';

describe('createAiRequestCoalescer', () => {
  it('shares one execution across concurrent callers of the same key', async () => {
    const coalescer = createAiRequestCoalescer({ successTtlMs: 60_000 });
    let runs = 0;
    const execute = async () => {
      runs += 1;
      await new Promise((resolve) => setTimeout(resolve, 20));
      return { ok: true, runs };
    };

    const [a, b] = await Promise.all([
      coalescer.run('screen:user-1:req-1', execute),
      coalescer.run('screen:user-1:req-1', execute),
    ]);

    expect(runs).toBe(1);
    expect(a.coalesced || b.coalesced).toBe(true);
    expect(a.value).toEqual(b.value);
  });

  it('reuses a short-TTL success for a later identical key', async () => {
    const coalescer = createAiRequestCoalescer({ successTtlMs: 60_000 });
    let runs = 0;
    const execute = async () => {
      runs += 1;
      return { n: runs };
    };

    const first = await coalescer.run('lb:user-1:req-2', execute);
    const second = await coalescer.run('lb:user-1:req-2', execute);

    expect(first.coalesced).toBe(false);
    expect(second.coalesced).toBe(true);
    expect(runs).toBe(1);
    expect(second.value).toEqual(first.value);
  });

  it('does not reuse failures for later calls', async () => {
    const coalescer = createAiRequestCoalescer({ successTtlMs: 60_000 });
    let runs = 0;
    const execute = async () => {
      runs += 1;
      if (runs === 1) {
        throw new Error('provider failed');
      }
      return { recovered: true };
    };

    await expect(coalescer.run('lb:user-1:req-3', execute)).rejects.toThrow('provider failed');
    const recovered = await coalescer.run('lb:user-1:req-3', execute);
    expect(runs).toBe(2);
    expect(recovered.coalesced).toBe(false);
    expect(recovered.value).toEqual({ recovered: true });
  });

  it('keeps distinct users and request ids independent', async () => {
    const coalescer = createAiRequestCoalescer({ successTtlMs: 60_000 });
    let runs = 0;
    const execute = async () => {
      runs += 1;
      return runs;
    };

    await coalescer.run(aiRequestCoalesceKey('vision', 'user-a', 'req-a'), execute);
    await coalescer.run(aiRequestCoalesceKey('vision', 'user-b', 'req-a'), execute);
    await coalescer.run(aiRequestCoalesceKey('vision', 'user-a', 'req-b'), execute);

    expect(runs).toBe(3);
  });
});
