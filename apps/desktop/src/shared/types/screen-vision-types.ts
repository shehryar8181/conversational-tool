export const SCREEN_VISION_ERROR_CODES = [
  'no_capture',
  'consent_required',
  'invalid_image',
  'image_too_large',
  'unsupported',
  'unauthorized',
  'provider_unavailable',
  'quota_exceeded',
  'timeout',
  'canceled',
  'failed',
  'busy',
] as const;
export type ScreenVisionErrorCode = (typeof SCREEN_VISION_ERROR_CODES)[number];

export type ScreenVisionUiPhase =
  | 'idle'
  | 'awaiting_consent'
  | 'preparing'
  | 'analyzing'
  | 'ready'
  | 'error';

export interface ScreenVisionUnderstandRequest {
  readonly requestId: string;
  readonly captureId: string;
  readonly mimeType: 'image/png';
  readonly width: number;
  readonly height: number;
  readonly pngBytes: Uint8Array;
  readonly instruction?: string;
  readonly conversationMode?: string;
  readonly responseStyle?: string;
  readonly outputLanguage?: string;
}

export interface ScreenVisionUnderstandResult {
  readonly ok: boolean;
  readonly requestId?: string;
  readonly captureId?: string;
  readonly answerId?: string;
  readonly answerText?: string;
  readonly responseLanguage?: string;
  readonly requiresPersonalization?: boolean;
  readonly message?: string;
  readonly code?: ScreenVisionErrorCode;
}

export interface DesktopScreenVisionSnapshot {
  readonly phase: ScreenVisionUiPhase;
  readonly disclosureAcknowledged: boolean;
  readonly pendingRequestId: string | null;
  readonly lastCaptureId: string | null;
  readonly errorMessage: string | null;
  readonly errorCode: ScreenVisionErrorCode | null;
}

export const INITIAL_SCREEN_VISION_SNAPSHOT: DesktopScreenVisionSnapshot = {
  phase: 'idle',
  disclosureAcknowledged: false,
  pendingRequestId: null,
  lastCaptureId: null,
  errorMessage: null,
  errorCode: null,
};
