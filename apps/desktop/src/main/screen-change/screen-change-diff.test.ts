import { describe, expect, it } from 'vitest';

import {
  bgraToGrayscale,
  computeFrameDiff,
  createSolidGrayscaleFrame,
  fitCompareDimensions,
  rgbaToGrayscale,
} from './screen-change-diff.js';

describe('screen-change-diff', () => {
  it('converts BGRA and RGBA to deterministic luminance', () => {
    // Magenta-ish: R=200 G=0 B=100 → luma ≈ 0.299*200 + 0.114*100 = 71.2
    const bgra = Uint8Array.from([100, 0, 200, 255]);
    const rgba = Uint8Array.from([200, 0, 100, 255]);
    expect(bgraToGrayscale(bgra, 1, 1)[0]).toBe(71);
    expect(rgbaToGrayscale(rgba, 1, 1)[0]).toBe(71);
  });

  it('fits compare dimensions while preserving aspect ratio', () => {
    expect(fitCompareDimensions(1920, 1080, 64, 36)).toEqual({ width: 64, height: 36 });
    expect(fitCompareDimensions(1080, 1920, 64, 36)).toEqual({ width: 20, height: 36 });
    expect(fitCompareDimensions(32, 18, 64, 36)).toEqual({ width: 32, height: 18 });
  });

  it('reports no meaningful change for identical frames', () => {
    const a = createSolidGrayscaleFrame(8, 4, 120);
    const b = createSolidGrayscaleFrame(8, 4, 120);
    const result = computeFrameDiff(a, b);
    expect(result.compatible).toBe(true);
    if (result.compatible) {
      expect(result.meaningfulChange).toBe(false);
      expect(result.meanAbsoluteDifference).toBe(0);
      expect(result.changedPixelRatio).toBe(0);
    }
  });

  it('ignores tiny luminance differences below both thresholds', () => {
    const baseline = createSolidGrayscaleFrame(10, 10, 100);
    const quieter = createSolidGrayscaleFrame(10, 10, 103); // delta 3
    const quietResult = computeFrameDiff(baseline, quieter);
    expect(quietResult.compatible).toBe(true);
    if (quietResult.compatible) {
      expect(quietResult.changedPixelCount).toBe(0);
      expect(quietResult.meaningfulChange).toBe(false);
    }
  });

  it('detects a large screen transition', () => {
    const baseline = createSolidGrayscaleFrame(16, 9, 20);
    const current = createSolidGrayscaleFrame(16, 9, 220);
    const result = computeFrameDiff(baseline, current);
    expect(result.compatible).toBe(true);
    if (result.compatible) {
      expect(result.meaningfulChange).toBe(true);
      expect(result.changedPixelRatio).toBe(1);
      expect(result.meanAbsoluteDifference).toBe(200);
    }
  });

  it('detects localized meaningful pixel changes by ratio', () => {
    const width = 10;
    const height = 10;
    const baseline = createSolidGrayscaleFrame(width, height, 40);
    const currentPixels = new Uint8Array(baseline.pixels);
    for (let i = 0; i < 8; i += 1) {
      currentPixels[i] = 200;
    }
    const current = {
      ...baseline,
      pixels: currentPixels,
    };
    const result = computeFrameDiff(baseline, current);
    expect(result.compatible).toBe(true);
    if (result.compatible) {
      expect(result.changedPixelRatio).toBeCloseTo(0.08, 5);
      expect(result.meaningfulChange).toBe(true);
    }
  });

  it('returns incompatible for mismatched dimensions', () => {
    const a = createSolidGrayscaleFrame(8, 4, 10);
    const b = createSolidGrayscaleFrame(4, 8, 10);
    expect(computeFrameDiff(a, b)).toEqual({ compatible: false });
  });

  it('produces no OCR or semantic fields', () => {
    const a = createSolidGrayscaleFrame(4, 4, 0);
    const b = createSolidGrayscaleFrame(4, 4, 255);
    const result = computeFrameDiff(a, b);
    expect(JSON.stringify(result)).not.toMatch(/ocr|text|question|answer|vision/i);
  });
});
