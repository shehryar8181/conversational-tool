import {
  SCREEN_CHANGE_CHANGED_PIXEL_RATIO,
  SCREEN_CHANGE_MEAN_ABS_DELTA,
  SCREEN_CHANGE_PIXEL_LUMA_DELTA,
} from './screen-change-constants.js';

/** Compact luminance frame used only for difference detection. */
export interface GrayscaleFrame {
  readonly width: number;
  readonly height: number;
  /** One byte per pixel, row-major, length = width * height. */
  readonly pixels: Uint8Array;
  /** Native sample dimensions before compare resize (for geometry checks). */
  readonly sourceWidth: number;
  readonly sourceHeight: number;
}

export interface FrameDiffMetrics {
  readonly meanAbsoluteDifference: number;
  readonly changedPixelRatio: number;
  readonly changedPixelCount: number;
  readonly pixelCount: number;
}

export interface FrameDiffThresholds {
  readonly pixelLumaDelta: number;
  readonly changedPixelRatio: number;
  readonly meanAbsoluteDifference: number;
}

export const DEFAULT_FRAME_DIFF_THRESHOLDS: FrameDiffThresholds = {
  pixelLumaDelta: SCREEN_CHANGE_PIXEL_LUMA_DELTA,
  changedPixelRatio: SCREEN_CHANGE_CHANGED_PIXEL_RATIO,
  meanAbsoluteDifference: SCREEN_CHANGE_MEAN_ABS_DELTA,
};

export type FrameCompareResult =
  | { readonly compatible: false }
  | ({ readonly compatible: true; readonly meaningfulChange: boolean } & FrameDiffMetrics);

/**
 * Convert BGRA (Electron NativeImage.getBitmap) to Rec. 601 grayscale luminance.
 */
export function bgraToGrayscale(bgra: Uint8Array, width: number, height: number): Uint8Array {
  const pixelCount = width * height;
  if (bgra.byteLength < pixelCount * 4) {
    throw new Error('BGRA buffer shorter than expected dimensions');
  }
  const out = new Uint8Array(pixelCount);
  for (let i = 0, p = 0; i < pixelCount; i += 1, p += 4) {
    const b = bgra[p]!;
    const g = bgra[p + 1]!;
    const r = bgra[p + 2]!;
    out[i] = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
  }
  return out;
}

/**
 * Convert RGBA (common test fixtures) to Rec. 601 grayscale luminance.
 */
export function rgbaToGrayscale(rgba: Uint8Array, width: number, height: number): Uint8Array {
  const pixelCount = width * height;
  if (rgba.byteLength < pixelCount * 4) {
    throw new Error('RGBA buffer shorter than expected dimensions');
  }
  const out = new Uint8Array(pixelCount);
  for (let i = 0, p = 0; i < pixelCount; i += 1, p += 4) {
    const r = rgba[p]!;
    const g = rgba[p + 1]!;
    const b = rgba[p + 2]!;
    out[i] = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
  }
  return out;
}

export function createSolidGrayscaleFrame(
  width: number,
  height: number,
  luminance: number,
  sourceWidth = width,
  sourceHeight = height,
): GrayscaleFrame {
  const value = Math.max(0, Math.min(255, Math.round(luminance)));
  return {
    width,
    height,
    pixels: new Uint8Array(width * height).fill(value),
    sourceWidth,
    sourceHeight,
  };
}

export function computeFrameDiff(
  baseline: GrayscaleFrame,
  current: GrayscaleFrame,
  thresholds: FrameDiffThresholds = DEFAULT_FRAME_DIFF_THRESHOLDS,
): FrameCompareResult {
  if (
    baseline.width !== current.width ||
    baseline.height !== current.height ||
    baseline.pixels.byteLength !== current.pixels.byteLength ||
    baseline.pixels.byteLength !== baseline.width * baseline.height
  ) {
    return { compatible: false };
  }

  const pixelCount = baseline.pixels.byteLength;
  if (pixelCount === 0) {
    return { compatible: false };
  }

  let absoluteSum = 0;
  let changedPixelCount = 0;
  for (let i = 0; i < pixelCount; i += 1) {
    const delta = Math.abs(baseline.pixels[i]! - current.pixels[i]!);
    absoluteSum += delta;
    if (delta >= thresholds.pixelLumaDelta) {
      changedPixelCount += 1;
    }
  }

  const meanAbsoluteDifference = absoluteSum / pixelCount;
  const changedPixelRatio = changedPixelCount / pixelCount;
  const meaningfulChange =
    changedPixelRatio >= thresholds.changedPixelRatio ||
    meanAbsoluteDifference >= thresholds.meanAbsoluteDifference;

  return {
    compatible: true,
    meaningfulChange,
    meanAbsoluteDifference,
    changedPixelRatio,
    changedPixelCount,
    pixelCount,
  };
}

/** Fit source dimensions into a max box while preserving aspect ratio. */
export function fitCompareDimensions(
  sourceWidth: number,
  sourceHeight: number,
  maxWidth: number,
  maxHeight: number,
): { readonly width: number; readonly height: number } {
  if (
    !Number.isFinite(sourceWidth) ||
    !Number.isFinite(sourceHeight) ||
    sourceWidth < 1 ||
    sourceHeight < 1
  ) {
    throw new Error('Invalid source dimensions for compare fit');
  }
  const scale = Math.min(maxWidth / sourceWidth, maxHeight / sourceHeight, 1);
  return {
    width: Math.max(1, Math.round(sourceWidth * scale)),
    height: Math.max(1, Math.round(sourceHeight * scale)),
  };
}
