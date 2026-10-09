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
  REALTIME_CLOSE_CODES,
  REALTIME_DEFAULT_MAX_PROTOCOL_VIOLATIONS,
  REALTIME_MAX_MESSAGE_BYTES,
  REALTIME_MAX_STRING_LENGTH,
  REALTIME_PATH,
  REALTIME_PROTOCOL_VERSION,
  type RealtimeCloseCode,
} from './constants.js';

export {
  REALTIME_ERROR_CODES,
  TERMINAL_REALTIME_ERROR_CODES,
  isTerminalRealtimeError,
  safeRealtimeErrorMessage,
  type RealtimeErrorCode,
} from './error-codes.js';

export {
  CLIENT_TO_SERVER_MESSAGE_TYPES,
  SERVER_TO_CLIENT_MESSAGE_TYPES,
  audioChunkMessageSchema,
  clientToServerMessageSchema,
  connectionCloseMessageSchema,
  connectionErrorMessageSchema,
  connectionPingMessageSchema,
  connectionPongMessageSchema,
  connectionReadyMessageSchema,
  realtimeMessageSchema,
  serverToClientMessageSchema,
  transcriptFinalMessageSchema,
  transcriptPartialMessageSchema,
  transcriptionErrorMessageSchema,
  transcriptionReadyMessageSchema,
  transcriptionStartMessageSchema,
  transcriptionStopMessageSchema,
  transcriptionStoppedMessageSchema,
  type AudioChunkMessage,
  type ClientToServerMessage,
  type ClientToServerMessageType,
  type ConnectionCloseMessage,
  type ConnectionErrorMessage,
  type ConnectionPingMessage,
  type ConnectionPongMessage,
  type ConnectionReadyMessage,
  type HeartbeatPayload,
  type RealtimeEvent,
  type RealtimeEventType,
  type RealtimeMessage,
  type RealtimeMessageType,
  type ServerToClientMessage,
  type ServerToClientMessageType,
  type TranscriptFinalMessage,
  type TranscriptPartialMessage,
  type TranscriptionAudioFormat,
  type TranscriptionErrorMessage,
  type TranscriptionReadyMessage,
  type TranscriptionStartMessage,
  type TranscriptionStopMessage,
  type TranscriptionStoppedMessage,
} from './protocol.js';

export {
  createAssistanceConfigureMessage,
  createAssistanceErrorMessage,
  createAssistanceRequestMessage,
  createAssistanceSkippedMessage,
  createAssistanceStatusMessage,
  createAssistanceSuggestionMessage,
  createAudioChunkMessage,
  createConnectionCloseMessage,
  createConnectionErrorMessage,
  createConnectionPingMessage,
  createConnectionPongMessage,
  createConnectionReadyMessage,
  createTranscriptFinalMessage,
  createTranscriptPartialMessage,
  createTranscriptionErrorMessage,
  createTranscriptionReadyMessage,
  createTranscriptionStartMessage,
  createTranscriptionStopMessage,
  createTranscriptionStoppedMessage,
  decodeAudioBase64,
  deriveRealtimeWebSocketUrl,
  parseClientToServerMessage,
  parseServerToClientMessage,
  serializeRealtimeMessage,
  type ParseRealtimeMessageFailure,
  type ParseRealtimeMessageResult,
  type ParseRealtimeMessageSuccess,
} from './serialize.js';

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
  ASSISTANCE_MAX_CUSTOM_LANGUAGE_LENGTH,
  ASSISTANCE_MAX_SOURCE_SEGMENT_IDS,
  ASSISTANCE_MAX_SUGGESTION_LENGTH,
  ASSISTANCE_RESPONSE_STYLES,
  ASSISTANCE_STATUS_PHASES,
  ASSISTANCE_TRIGGER_TYPES,
  type AssistanceConversationMode,
  type AssistanceLanguagePreset,
  type AssistanceResponseStyle,
  type AssistanceStatusPhase,
  type AssistanceTriggerType,
} from './assistance-constants.js';

export {
  ASSISTANCE_ERROR_CODES,
  RECOVERABLE_ASSISTANCE_ERROR_CODES,
  isRecoverableAssistanceError,
  safeAssistanceErrorMessage,
  type AssistanceErrorCode,
} from './assistance-error-codes.js';

export {
  assistanceConfigureMessageSchema,
  assistanceConfigurePayloadSchema,
  assistanceErrorMessageSchema,
  assistanceRequestMessageSchema,
  assistanceRequestPayloadSchema,
  assistanceSkippedMessageSchema,
  assistanceStatusMessageSchema,
  assistanceSuggestionMessageSchema,
  type AssistanceConfigureMessage,
  type AssistanceConfigurePayload,
  type AssistanceErrorMessage,
  type AssistanceRequestMessage,
  type AssistanceRequestPayload,
  type AssistanceSkippedMessage,
  type AssistanceStatusMessage,
  type AssistanceSuggestionMessage,
} from './protocol.js';
