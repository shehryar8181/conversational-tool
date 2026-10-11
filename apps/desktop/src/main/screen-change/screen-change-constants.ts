/**
 * M26 screen-change detection constants.
 * Tuned for lightweight continuous comparison; not claimed to be universally optimal.
 */

/** Target comparison width (px). Actual size preserves aspect ratio inside this box. */
export const SCREEN_CHANGE_COMPARE_MAX_WIDTH = 64;

/** Target comparison height (px). */
export const SCREEN_CHANGE_COMPARE_MAX_HEIGHT = 36;

/**
 * Low-resolution capture request edge (px) before downscaling to the compare size.
 * Fresh samples reuse desktopCapturer — not the M25 full-resolution preview path.
 */
export const SCREEN_CHANGE_SAMPLE_THUMBNAIL_MAX = 128;

/** Nominal delay between completed samples before scheduling the next. */
export const SCREEN_CHANGE_SAMPLE_INTERVAL_MS = 2_000;

/** Bound a single monitoring sample capture. */
export const SCREEN_CHANGE_SAMPLE_TIMEOUT_MS = 10_000;

/**
 * Absolute luminance delta (0–255) above which a compare pixel counts as changed.
 * Suppresses cursor/caret/anti-aliasing noise.
 */
export const SCREEN_CHANGE_PIXEL_LUMA_DELTA = 18;

/**
 * Minimum fraction of compare pixels that must exceed PIXEL_LUMA_DELTA
 * to count as a meaningful visual change.
 */
export const SCREEN_CHANGE_CHANGED_PIXEL_RATIO = 0.06;

/**
 * Mean absolute luminance difference (0–255) that alone counts as a meaningful change
 * even if the changed-pixel ratio is slightly below threshold.
 */
export const SCREEN_CHANGE_MEAN_ABS_DELTA = 8;

/**
 * Consecutive samples that must agree a change occurred before emitting an event.
 * With a 2s interval this adds up to ~2s confirmation delay after the first differing sample.
 */
export const SCREEN_CHANGE_CONFIRM_SAMPLES = 2;

/** Fatal monitoring after this many consecutive sample failures. */
export const SCREEN_CHANGE_MAX_CONSECUTIVE_FAILURES = 3;

/** Relative source geometry change that forces a baseline reset + geometry event. */
export const SCREEN_CHANGE_GEOMETRY_CHANGE_RATIO = 0.02;
