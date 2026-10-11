import type { NativeImage } from 'electron';

import {
  SCREEN_CHANGE_COMPARE_MAX_HEIGHT,
  SCREEN_CHANGE_COMPARE_MAX_WIDTH,
} from './screen-change-constants.js';
import {
  bgraToGrayscale,
  fitCompareDimensions,
  type GrayscaleFrame,
} from './screen-change-diff.js';

export type NormalizeNativeImageResult =
  | { readonly ok: true; readonly frame: GrayscaleFrame }
  | { readonly ok: false; readonly reason: 'empty' | 'invalid_dimensions' | 'decode_failed' };

/**
 * Downscale a NativeImage to a compact grayscale comparison frame.
 * Does not retain the original image bytes after success.
 */
export function normalizeNativeImageForCompare(
  image: NativeImage,
  maxWidth: number = SCREEN_CHANGE_COMPARE_MAX_WIDTH,
  maxHeight: number = SCREEN_CHANGE_COMPARE_MAX_HEIGHT,
): NormalizeNativeImageResult {
  try {
    if (image.isEmpty()) {
      return { ok: false, reason: 'empty' };
    }

    const size = image.getSize();
    if (
      !Number.isFinite(size.width) ||
      !Number.isFinite(size.height) ||
      size.width < 1 ||
      size.height < 1
    ) {
      return { ok: false, reason: 'invalid_dimensions' };
    }

    const compareSize = fitCompareDimensions(size.width, size.height, maxWidth, maxHeight);
    const resized =
      size.width === compareSize.width && size.height === compareSize.height
        ? image
        : image.resize({
            width: compareSize.width,
            height: compareSize.height,
            quality: 'better',
          });

    if (resized.isEmpty()) {
      return { ok: false, reason: 'empty' };
    }

    const resizedSize = resized.getSize();
    if (resizedSize.width < 1 || resizedSize.height < 1) {
      return { ok: false, reason: 'invalid_dimensions' };
    }

    const bitmap = resized.toBitmap();
    if (!bitmap || bitmap.byteLength < resizedSize.width * resizedSize.height * 4) {
      return { ok: false, reason: 'decode_failed' };
    }

    const pixels = bgraToGrayscale(
      new Uint8Array(bitmap.buffer, bitmap.byteOffset, bitmap.byteLength),
      resizedSize.width,
      resizedSize.height,
    );

    return {
      ok: true,
      frame: {
        width: resizedSize.width,
        height: resizedSize.height,
        pixels,
        sourceWidth: size.width,
        sourceHeight: size.height,
      },
    };
  } catch {
    return { ok: false, reason: 'decode_failed' };
  }
}
