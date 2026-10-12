/**
 * Browser / Electron-renderer-safe exports (no Node built-ins).
 * Desktop renderer must import from `@project/realtime/browser`.
 */
export {
  TRANSCRIPTION_AUDIO_ENCODING,
  TRANSCRIPTION_BYTES_PER_CHUNK,
  TRANSCRIPTION_CHANNEL_COUNT,
  TRANSCRIPTION_CHUNK_DURATION_MS,
  TRANSCRIPTION_MAX_AUDIO_BASE64_LENGTH,
  TRANSCRIPTION_MAX_AUDIO_BYTES,
  TRANSCRIPTION_MAX_TEXT_LENGTH,
  TRANSCRIPTION_MAX_VISIBLE_SEGMENTS,
  TRANSCRIPTION_SAMPLE_RATE_HZ,
  TRANSCRIPTION_SAMPLES_PER_CHUNK,
} from './audio-constants.js';

export {
  bytesToBase64,
  downmixToMono,
  encodePcm16Chunk,
  floatToPcm16le,
  resampleLinearMono,
  splitPcm16Frames,
} from './audio-pcm.js';

export {
  CAPTURE_PHASES,
  TRANSCRIPTION_CLIENT_PHASES,
  type CapturePhase,
  type TranscriptionClientPhase,
} from './capture-lifecycle.js';

export {
  REALTIME_CLIENT_PHASES,
  type RealtimeClientPhase,
  type RealtimeClientSnapshot,
} from './client-lifecycle.js';

export {
  RECOVERABLE_TRANSCRIPTION_ERROR_CODES,
  TERMINAL_TRANSCRIPTION_ERROR_CODES,
  TRANSCRIPTION_ERROR_CODES,
  isRecoverableTranscriptionError,
  isTerminalTranscriptionError,
  safeTranscriptionErrorMessage,
  type TranscriptionErrorCode,
} from './transcription-error-codes.js';

export {
  ASSISTANCE_CONVERSATION_MODES,
  ASSISTANCE_LANGUAGE_PRESETS,
  ASSISTANCE_RESPONSE_STYLES,
  ASSISTANCE_STATUS_PHASES,
  ASSISTANCE_TRIGGER_TYPES,
  CLIENT_CLARIFY_REQUIREMENTS_INSTRUCTION,
  CLIENT_FOLLOW_UP_DRAFT_INSTRUCTION,
  MEETING_ACTION_ITEMS_INSTRUCTION,
  MEETING_SUMMARY_INSTRUCTION,
  type AssistanceConversationMode,
  type AssistanceResponseStyle,
  type AssistanceStatusPhase,
  type AssistanceTriggerType,
} from './assistance-constants.js';

export {
  ASSISTANCE_ERROR_CODES,
  safeAssistanceErrorMessage,
  type AssistanceErrorCode,
} from './assistance-error-codes.js';

export {
  ASSISTANCE_INPUT_LANGUAGE_PRESETS,
  canonicalizeLanguageTag,
  extractExplicitResponseLanguageInstruction,
  isAssistanceInputLanguagePreset,
  isAssistanceLanguagePreset,
  isRtlLanguageTag,
  isValidInputLanguagePreference,
  isValidOutputLanguagePreference,
  normalizeLanguageTag,
  resolveResponseLanguagePolicy,
  toTranscriptionLanguageHint,
  type AssistanceInputLanguagePreset,
  type LanguageResolutionInput,
  type LanguageResolutionResult,
  type LanguageResolutionSource,
} from './language.js';
