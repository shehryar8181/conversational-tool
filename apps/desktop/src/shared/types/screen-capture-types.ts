export const SCREEN_CAPTURE_SOURCE_KINDS = ['screen', 'window'] as const;
export type ScreenCaptureSourceKind = (typeof SCREEN_CAPTURE_SOURCE_KINDS)[number];

export const SCREEN_CAPTURE_ERROR_CODES = [
  'enumeration_failed',
  'no_sources',
  'source_unavailable',
  'permission_denied',
  'invalid_selection',
  'capture_failed',
  'image_too_large',
  'empty_image',
  'unsupported',
  'busy',
  'canceled',
  'timeout',
] as const;
export type ScreenCaptureErrorCode = (typeof SCREEN_CAPTURE_ERROR_CODES)[number];

/** Sanitized capture source presented to the renderer for explicit selection. */
export interface DesktopScreenCaptureSource {
  readonly id: string;
  readonly kind: ScreenCaptureSourceKind;
  readonly label: string;
  /** Small picker thumbnail as a data URL, or null when unavailable. */
  readonly thumbnailDataUrl: string | null;
}

export interface DesktopScreenCaptureImageMeta {
  readonly captureId: string;
  readonly sourceId: string;
  readonly sourceKind: ScreenCaptureSourceKind;
  readonly sourceLabel: string;
  readonly width: number;
  readonly height: number;
  readonly capturedAt: string;
  readonly mimeType: 'image/png';
  readonly byteLength: number;
}

/** Completed capture payload transferred over IPC (PNG bytes only). */
export interface DesktopScreenCaptureImage extends DesktopScreenCaptureImageMeta {
  readonly pngBytes: Uint8Array;
}

export interface ScreenCaptureListSourcesResult {
  readonly ok: boolean;
  readonly sources: readonly DesktopScreenCaptureSource[];
  readonly message?: string;
  readonly code?: ScreenCaptureErrorCode;
}

export interface ScreenCaptureCaptureResult {
  readonly ok: boolean;
  readonly image?: DesktopScreenCaptureImage;
  readonly message?: string;
  readonly code?: ScreenCaptureErrorCode;
}

export interface ScreenCaptureCaptureRequest {
  readonly sourceId: string;
}

export type ScreenCaptureUiPhase =
  'idle' | 'listing' | 'selecting' | 'capturing' | 'ready' | 'error';

export interface DesktopScreenCaptureSnapshot {
  readonly phase: ScreenCaptureUiPhase;
  readonly sources: readonly DesktopScreenCaptureSource[];
  readonly selectedSourceId: string | null;
  readonly capture: DesktopScreenCaptureImageMeta | null;
  /** Object URL for the current preview; revoked on clear/replace. */
  readonly previewUrl: string | null;
  readonly errorMessage: string | null;
  readonly errorCode: ScreenCaptureErrorCode | null;
  readonly operationId: number;
}

export const INITIAL_SCREEN_CAPTURE_SNAPSHOT: DesktopScreenCaptureSnapshot = {
  phase: 'idle',
  sources: [],
  selectedSourceId: null,
  capture: null,
  previewUrl: null,
  errorMessage: null,
  errorCode: null,
  operationId: 0,
};
