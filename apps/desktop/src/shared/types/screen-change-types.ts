import type { ScreenCaptureSourceKind } from './screen-capture-types.js';

export const SCREEN_CHANGE_ERROR_CODES = [
  'no_source',
  'invalid_selection',
  'source_unavailable',
  'permission_denied',
  'capture_failed',
  'empty_image',
  'timeout',
  'busy',
  'already_monitoring',
  'unsupported',
] as const;
export type ScreenChangeErrorCode = (typeof SCREEN_CHANGE_ERROR_CODES)[number];

export const SCREEN_CHANGE_MONITOR_PHASES = [
  'stopped',
  'starting',
  'monitoring',
  'change_detected',
  'source_unavailable',
  'capture_failed',
] as const;
export type ScreenChangeMonitorPhase = (typeof SCREEN_CHANGE_MONITOR_PHASES)[number];

export const SCREEN_CHANGE_REASONS = ['visual_difference', 'geometry_change'] as const;
export type ScreenChangeReason = (typeof SCREEN_CHANGE_REASONS)[number];

/** Non-sensitive change metadata for UI status only — never includes image bytes. */
export interface DesktopScreenChangeEvent {
  readonly sequence: number;
  readonly detectedAt: string;
  readonly sourceId: string;
  readonly sourceLabel: string;
  readonly sourceKind: ScreenCaptureSourceKind;
  readonly reason: ScreenChangeReason;
  readonly changedPixelRatio: number;
  readonly meanAbsoluteDifference: number;
}

export interface DesktopScreenChangeSnapshot {
  readonly phase: ScreenChangeMonitorPhase;
  readonly monitoring: boolean;
  readonly sourceId: string | null;
  readonly sourceLabel: string | null;
  readonly sourceKind: ScreenCaptureSourceKind | null;
  readonly lastChange: DesktopScreenChangeEvent | null;
  readonly errorMessage: string | null;
  readonly errorCode: ScreenChangeErrorCode | null;
  readonly sessionId: number;
}

export const INITIAL_SCREEN_CHANGE_SNAPSHOT: DesktopScreenChangeSnapshot = {
  phase: 'stopped',
  monitoring: false,
  sourceId: null,
  sourceLabel: null,
  sourceKind: null,
  lastChange: null,
  errorMessage: null,
  errorCode: null,
  sessionId: 0,
};

export interface ScreenChangeStartRequest {
  readonly sourceId: string;
}

export interface ScreenChangeStartResult {
  readonly ok: boolean;
  readonly snapshot: DesktopScreenChangeSnapshot;
  readonly message?: string;
  readonly code?: ScreenChangeErrorCode;
}

export interface ScreenChangeStopResult {
  readonly ok: boolean;
  readonly snapshot: DesktopScreenChangeSnapshot;
}

export interface ScreenChangeGetSnapshotResult {
  readonly ok: boolean;
  readonly snapshot: DesktopScreenChangeSnapshot;
}
