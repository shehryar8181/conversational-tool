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

export type ScreenVisionPurpose = 'understand' | 'coding' | 'debugging';

export type ScreenVisionPendingAction = ScreenVisionPurpose;

export interface ScreenVisionUnderstandRequest {
  readonly requestId: string;
  readonly captureId: string;
  readonly mimeType: 'image/png';
  readonly width: number;
  readonly height: number;
  readonly pngBytes: Uint8Array;
  readonly instruction?: string;
  /** `understand` (M27), `coding` (M28), or `debugging` (M29). Defaults to understand. */
  readonly purpose?: ScreenVisionPurpose;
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
  /** Which screen action is in flight or awaiting consent. */
  readonly pendingAction: ScreenVisionPendingAction | null;
  readonly errorMessage: string | null;
  readonly errorCode: ScreenVisionErrorCode | null;
}

export const INITIAL_SCREEN_VISION_SNAPSHOT: DesktopScreenVisionSnapshot = {
  phase: 'idle',
  disclosureAcknowledged: false,
  pendingRequestId: null,
  lastCaptureId: null,
  pendingAction: null,
  errorMessage: null,
  errorCode: null,
};

/** Live ON mode — extract session context instead of a one-off spoken answer. */
export const DEFAULT_LIVE_SCREEN_CONTEXT_UI_INSTRUCTION =
  'Extract concise session screen context for later assistance. Prefer structured bullets covering: the visible problem or question; programming language and requested function signature; constraints and expected input/output; relevant visible code; error messages or test failures; and other changes that matter to the current task. If essential text cannot be read, state that limitation. Do not invent requirements. Do not solve the problem yet unless the screen itself states a complete solvable task and enough constraints are visible — in that case still keep the summary concise.';

export const DEFAULT_SCREEN_CODING_UI_INSTRUCTION =
  'Solve the coding problem shown in this screenshot. Explain the approach, provide complete code matching any visible function signature and language requirements, and include time and space complexity.';

export const DEFAULT_SCREEN_DEBUGGING_UI_INSTRUCTION =
  'Diagnose the failure shown in this screenshot. Identify the likely root cause from visible evidence, propose the smallest targeted fix, and suggest focused verification. Note anything that is unclear or unreadable.';
