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
