/** Picker thumbnail box (aspect preserved by Electron). */
export const SCREEN_CAPTURE_THUMBNAIL_SIZE = {
  width: 160,
  height: 90,
} as const;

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

/** Maximum thumbnail data-URL length for picker items. */
export const SCREEN_CAPTURE_MAX_THUMBNAIL_DATA_URL_LENGTH = 120_000;
