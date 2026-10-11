/**
 * Listing uses a zero thumbnail size so Electron skips DWM thumbnail generation.
 * Generating thumbnails for every window is a known hang risk on Windows and can
 * also produce oversized IPC payloads when converted to data URLs.
 */
export const SCREEN_CAPTURE_LIST_THUMBNAIL_SIZE = {
  width: 0,
  height: 0,
} as const;

/** Bound screen-source enumeration so the picker cannot wait forever. */
export const SCREEN_CAPTURE_SCREEN_ENUM_TIMEOUT_MS = 5_000;

/** Bound window-source enumeration separately from screens. */
export const SCREEN_CAPTURE_WINDOW_ENUM_TIMEOUT_MS = 8_000;

/** Bound a single capture snapshot. */
export const SCREEN_CAPTURE_CAPTURE_TIMEOUT_MS = 12_000;

/**
 * Maximum capture edge length (px). Electron scales the source thumbnail into this box.
 * Chosen for later vision workflows while bounding memory on large displays.
 */
export const SCREEN_CAPTURE_MAX_DIMENSION = 1920;

/** Maximum width × height after capture. */
export const SCREEN_CAPTURE_MAX_PIXELS =
  SCREEN_CAPTURE_MAX_DIMENSION * SCREEN_CAPTURE_MAX_DIMENSION;

/** Maximum encoded PNG payload transferred over IPC. */
export const SCREEN_CAPTURE_MAX_PNG_BYTES = 8 * 1024 * 1024;

/** Cap enumerated sources to keep the selector usable. */
export const SCREEN_CAPTURE_MAX_SOURCES = 48;

/** Truncate window/screen labels before exposing them to the renderer. */
export const SCREEN_CAPTURE_MAX_LABEL_LENGTH = 80;

/** Maximum thumbnail data-URL length when a thumbnail is present. */
export const SCREEN_CAPTURE_MAX_THUMBNAIL_DATA_URL_LENGTH = 120_000;
