/** Desktop microphone capture lifecycle phases (M14). */
export const CAPTURE_PHASES = [
  'idle',
  'requesting-permission',
  'starting',
  'recording',
  'stopping',
  'permission-denied',
  'device-unavailable',
  'error',
] as const;

export type CapturePhase = (typeof CAPTURE_PHASES)[number];

/** Transcription stream phases observed by the desktop client. */
export const TRANSCRIPTION_CLIENT_PHASES = [
  'idle',
  'starting',
  'ready',
  'stopping',
  'stopped',
  'error',
] as const;

export type TranscriptionClientPhase = (typeof TRANSCRIPTION_CLIENT_PHASES)[number];
