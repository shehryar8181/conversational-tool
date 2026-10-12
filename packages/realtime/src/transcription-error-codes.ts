/**
 * Stream-scoped transcription / capture error codes.
 * Distinct from connection-level REALTIME_ERROR_CODES.
 */
export const TRANSCRIPTION_ERROR_CODES = [
  'TRANSCRIPTION_UNAUTHORIZED',
  'TRANSCRIPTION_FORBIDDEN',
  'TRANSCRIPTION_NOT_READY',
  'TRANSCRIPTION_ALREADY_ACTIVE',
  'TRANSCRIPTION_STREAM_NOT_FOUND',
  'TRANSCRIPTION_INVALID_FORMAT',
  'TRANSCRIPTION_INVALID_LANGUAGE',
  'TRANSCRIPTION_INVALID_SEQUENCE',
  'TRANSCRIPTION_AUDIO_TOO_LARGE',
  'TRANSCRIPTION_RATE_LIMITED',
  'TRANSCRIPTION_QUOTA_EXCEEDED',
  'TRANSCRIPTION_DURATION_EXCEEDED',
  'TRANSCRIPTION_CONCURRENCY_LIMIT',
  'TRANSCRIPTION_BACKPRESSURE',
  'TRANSCRIPTION_PROVIDER_UNAVAILABLE',
  'TRANSCRIPTION_PROVIDER_TIMEOUT',
  'TRANSCRIPTION_PROVIDER_REJECTED',
  'TRANSCRIPTION_INCOMPLETE',
  'TRANSCRIPTION_INTERNAL_ERROR',
  'MICROPHONE_PERMISSION_DENIED',
  'MICROPHONE_UNAVAILABLE',
  'CAPTURE_FAILED',
] as const;

export type TranscriptionErrorCode = (typeof TRANSCRIPTION_ERROR_CODES)[number];

export const TERMINAL_TRANSCRIPTION_ERROR_CODES: ReadonlySet<TranscriptionErrorCode> = new Set([
  'TRANSCRIPTION_UNAUTHORIZED',
  'TRANSCRIPTION_FORBIDDEN',
  'TRANSCRIPTION_ALREADY_ACTIVE',
  'TRANSCRIPTION_STREAM_NOT_FOUND',
  'TRANSCRIPTION_INVALID_FORMAT',
  'TRANSCRIPTION_INVALID_LANGUAGE',
  'TRANSCRIPTION_INVALID_SEQUENCE',
  'TRANSCRIPTION_AUDIO_TOO_LARGE',
  'TRANSCRIPTION_RATE_LIMITED',
  'TRANSCRIPTION_QUOTA_EXCEEDED',
  'TRANSCRIPTION_DURATION_EXCEEDED',
  'TRANSCRIPTION_CONCURRENCY_LIMIT',
  'TRANSCRIPTION_BACKPRESSURE',
  'TRANSCRIPTION_PROVIDER_UNAVAILABLE',
  'TRANSCRIPTION_PROVIDER_TIMEOUT',
  'TRANSCRIPTION_PROVIDER_REJECTED',
  'TRANSCRIPTION_INCOMPLETE',
  'TRANSCRIPTION_INTERNAL_ERROR',
  'MICROPHONE_PERMISSION_DENIED',
  'MICROPHONE_UNAVAILABLE',
  'CAPTURE_FAILED',
]);

/** Recoverable: client may retry start after fixing transport / transient provider issues. */
export const RECOVERABLE_TRANSCRIPTION_ERROR_CODES: ReadonlySet<TranscriptionErrorCode> = new Set([
  'TRANSCRIPTION_NOT_READY',
  'TRANSCRIPTION_PROVIDER_UNAVAILABLE',
  'TRANSCRIPTION_PROVIDER_TIMEOUT',
]);

export function isTerminalTranscriptionError(code: TranscriptionErrorCode): boolean {
  return TERMINAL_TRANSCRIPTION_ERROR_CODES.has(code);
}

export function isRecoverableTranscriptionError(code: TranscriptionErrorCode): boolean {
  return RECOVERABLE_TRANSCRIPTION_ERROR_CODES.has(code);
}

export function safeTranscriptionErrorMessage(code: TranscriptionErrorCode): string {
  switch (code) {
    case 'TRANSCRIPTION_UNAUTHORIZED':
      return 'Authentication is required for transcription.';
    case 'TRANSCRIPTION_FORBIDDEN':
      return 'Your account is not entitled to use transcription.';
    case 'TRANSCRIPTION_NOT_READY':
      return 'The transcription stream is not ready for audio.';
    case 'TRANSCRIPTION_ALREADY_ACTIVE':
      return 'A transcription stream is already active.';
    case 'TRANSCRIPTION_STREAM_NOT_FOUND':
      return 'The transcription stream was not found.';
    case 'TRANSCRIPTION_INVALID_FORMAT':
      return 'The audio format is not supported.';
    case 'TRANSCRIPTION_INVALID_LANGUAGE':
      return 'The language hint is not supported.';
    case 'TRANSCRIPTION_INVALID_SEQUENCE':
      return 'Audio chunks were out of order or duplicated.';
    case 'TRANSCRIPTION_AUDIO_TOO_LARGE':
      return 'An audio chunk exceeded the allowed size.';
    case 'TRANSCRIPTION_RATE_LIMITED':
      return 'Audio is being sent too quickly.';
    case 'TRANSCRIPTION_QUOTA_EXCEEDED':
      return 'Your account has reached its transcription usage allowance for this period.';
    case 'TRANSCRIPTION_DURATION_EXCEEDED':
      return 'The maximum transcription duration was reached.';
    case 'TRANSCRIPTION_CONCURRENCY_LIMIT':
      return 'Too many transcription streams are active.';
    case 'TRANSCRIPTION_BACKPRESSURE':
      return 'The transcription pipeline is overloaded.';
    case 'TRANSCRIPTION_PROVIDER_UNAVAILABLE':
      return 'The transcription service is temporarily unavailable.';
    case 'TRANSCRIPTION_PROVIDER_TIMEOUT':
      return 'The transcription service timed out.';
    case 'TRANSCRIPTION_PROVIDER_REJECTED':
      return 'The transcription service rejected the session. Check API credentials and billing credits.';
    case 'TRANSCRIPTION_INCOMPLETE':
      return 'Transcription ended before a final result was available.';
    case 'TRANSCRIPTION_INTERNAL_ERROR':
      return 'A transcription error occurred.';
    case 'MICROPHONE_PERMISSION_DENIED':
      return 'Microphone access was denied.';
    case 'MICROPHONE_UNAVAILABLE':
      return 'No microphone is available.';
    case 'CAPTURE_FAILED':
      return 'Microphone capture failed.';
    default: {
      const _exhaustive: never = code;
      return _exhaustive;
    }
  }
}
