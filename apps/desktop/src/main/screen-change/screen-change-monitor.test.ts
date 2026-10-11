import { afterEach, describe, expect, it, vi } from 'vitest';

import { createSolidGrayscaleFrame } from './screen-change-diff.js';
import { createScreenChangeMonitor } from './screen-change-monitor.js';
import type { ScreenChangeSampleResult } from './screen-change-sample.js';

function okSample(
  luminance: number,
  overrides?: Partial<Extract<ScreenChangeSampleResult, { ok: true }>>,
): ScreenChangeSampleResult {
  return {
    ok: true,
    frame: createSolidGrayscaleFrame(8, 4, luminance, 800, 400),
    sourceId: 'screen:0:0',
    sourceKind: 'screen',
    sourceLabel: 'Display 1',
    ...overrides,
  };
}

describe('screen-change-monitor', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('is stopped by default and rejects start without a valid sample', async () => {
    const monitor = createScreenChangeMonitor({
      getPrimaryWindow: () => null,
      sampleSource: async () => ({
        ok: false,
        code: 'capture_failed',
        message: 'missing',
      }),
    });

    expect(monitor.getSnapshot().monitoring).toBe(false);
    expect(monitor.getSnapshot().phase).toBe('stopped');

    const result = await monitor.start('screen:0:0');
    expect(result.ok).toBe(false);
    expect(result.snapshot.monitoring).toBe(false);
    expect(result.snapshot.phase).toBe('capture_failed');
    expect(result.snapshot.lastChange).toBeNull();
  });

  it('establishes a baseline without emitting a change event', async () => {
    const sampleSource = vi.fn(async () => okSample(40));
    const monitor = createScreenChangeMonitor({
      getPrimaryWindow: () => null,
      sampleSource,
      intervalMs: 10_000,
      confirmSamples: 1,
    });

    const result = await monitor.start('screen:0:0');
    expect(result.ok).toBe(true);
    expect(result.snapshot.phase).toBe('monitoring');
    expect(result.snapshot.monitoring).toBe(true);
    expect(result.snapshot.lastChange).toBeNull();
    expect(sampleSource).toHaveBeenCalledTimes(1);
    monitor.dispose();
  });

  it('does not create duplicate loops on repeated start for the same source', async () => {
    const sampleSource = vi.fn(async () => okSample(40));
    const monitor = createScreenChangeMonitor({
      getPrimaryWindow: () => null,
      sampleSource,
      intervalMs: 10_000,
      confirmSamples: 1,
    });

    await monitor.start('screen:0:0');
    const second = await monitor.start('screen:0:0');
    expect(second.ok).toBe(false);
    expect(second.code).toBe('already_monitoring');
    expect(sampleSource).toHaveBeenCalledTimes(1);
    monitor.dispose();
  });

  it('detects a meaningful change after confirmation and advances the baseline', async () => {
    vi.useFakeTimers();
    let luminance = 40;
    const sampleSource = vi.fn(async () => okSample(luminance));
    const monitor = createScreenChangeMonitor({
      getPrimaryWindow: () => null,
      sampleSource,
      intervalMs: 100,
      confirmSamples: 1,
    });

    await monitor.start('screen:0:0');
    expect(monitor.getSnapshot().lastChange).toBeNull();

    luminance = 200;
    await vi.advanceTimersByTimeAsync(100);
    await Promise.resolve();

    const snapshot = monitor.getSnapshot();
    expect(snapshot.phase).toBe('change_detected');
    expect(snapshot.lastChange?.sequence).toBe(1);
    expect(snapshot.lastChange?.reason).toBe('visual_difference');
    expect(JSON.stringify(snapshot.lastChange)).not.toMatch(/png|base64|pixels|buffer/i);

    // Unchanged after baseline advance — no duplicate event
    await vi.advanceTimersByTimeAsync(100);
    await Promise.resolve();
    expect(monitor.getSnapshot().lastChange?.sequence).toBe(1);

    // Second distinct transition
    luminance = 10;
    await vi.advanceTimersByTimeAsync(100);
    await Promise.resolve();
    expect(monitor.getSnapshot().lastChange?.sequence).toBe(2);

    monitor.dispose();
  });

  it('stop cancels future samples and ignores in-flight completion', async () => {
    vi.useFakeTimers();
    const pending: {
      resolve: ((value: ScreenChangeSampleResult) => void) | null;
    } = { resolve: null };
    let call = 0;
    const sampleSource = vi.fn(async () => {
      call += 1;
      if (call === 1) {
        return okSample(40);
      }
      return await new Promise<ScreenChangeSampleResult>((resolve) => {
        pending.resolve = resolve;
      });
    });

    const monitor = createScreenChangeMonitor({
      getPrimaryWindow: () => null,
      sampleSource,
      intervalMs: 50,
      confirmSamples: 1,
    });

    await monitor.start('screen:0:0');
    await vi.advanceTimersByTimeAsync(50);
    expect(sampleSource).toHaveBeenCalledTimes(2);

    monitor.stop();
    expect(monitor.getSnapshot().monitoring).toBe(false);

    pending.resolve?.(okSample(220));
    await Promise.resolve();
    expect(monitor.getSnapshot().phase).toBe('stopped');
    expect(monitor.getSnapshot().lastChange).toBeNull();

    await vi.advanceTimersByTimeAsync(500);
    expect(sampleSource).toHaveBeenCalledTimes(2);
  });

  it('stops fatally when the source disappears', async () => {
    vi.useFakeTimers();
    let call = 0;
    const sampleSource = vi.fn(async (): Promise<ScreenChangeSampleResult> => {
      call += 1;
      if (call === 1) {
        return okSample(40);
      }
      return {
        ok: false,
        code: 'source_unavailable',
        message: 'gone',
      };
    });

    const monitor = createScreenChangeMonitor({
      getPrimaryWindow: () => null,
      sampleSource,
      intervalMs: 50,
      confirmSamples: 1,
    });

    await monitor.start('screen:0:0');
    await vi.advanceTimersByTimeAsync(50);
    await Promise.resolve();

    expect(monitor.getSnapshot().phase).toBe('source_unavailable');
    expect(monitor.getSnapshot().monitoring).toBe(false);
    await vi.advanceTimersByTimeAsync(200);
    expect(sampleSource).toHaveBeenCalledTimes(2);
  });

  it('does not overlap sample operations', async () => {
    vi.useFakeTimers();
    let inFlight = 0;
    let maxInFlight = 0;
    const pending: {
      resolve: ((value: ScreenChangeSampleResult) => void) | null;
    } = { resolve: null };
    let call = 0;

    const sampleSource = vi.fn(async () => {
      call += 1;
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      try {
        if (call === 1) {
          return okSample(40);
        }
        if (call === 2) {
          return await new Promise<ScreenChangeSampleResult>((resolve) => {
            pending.resolve = resolve;
          });
        }
        return okSample(40);
      } finally {
        inFlight -= 1;
      }
    });

    const monitor = createScreenChangeMonitor({
      getPrimaryWindow: () => null,
      sampleSource,
      intervalMs: 10,
      confirmSamples: 1,
    });

    await monitor.start('screen:0:0');
    await vi.advanceTimersByTimeAsync(10);
    expect(sampleSource).toHaveBeenCalledTimes(2);

    // While first follow-up is in flight, advancing timers must not start another
    await vi.advanceTimersByTimeAsync(100);
    expect(sampleSource).toHaveBeenCalledTimes(2);

    pending.resolve?.(okSample(40));
    await Promise.resolve();
    await vi.advanceTimersByTimeAsync(10);
    expect(maxInFlight).toBe(1);
    monitor.dispose();
  });
});
