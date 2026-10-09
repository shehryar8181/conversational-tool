export type {
  AiCompletionRequest,
  AiCompletionResponse,
  AiProvider,
  AiProviderId,
} from './provider-types.js';

export type {
  LiveTranscriptionFinalEvent,
  LiveTranscriptionPartialEvent,
  LiveTranscriptionProvider,
  LiveTranscriptionProviderEvent,
  LiveTranscriptionSession,
  LiveTranscriptionSessionDiagnostics,
  LiveTranscriptionSessionOptions,
} from './transcription/types.js';

export {
  OpenAiRealtimeTranscriptionProvider,
  classifyProviderError,
  createOpenAiRealtimeTranscriptionProvider,
  type OpenAiRealtimeTranscriptionConfig,
  type ProviderFailureCategory,
} from './transcription/openai-realtime-transcription.js';

export { FakeLiveTranscriptionProvider } from './transcription/fake-transcription-provider.js';

export type {
  AssistanceGenerationRequest,
  AssistanceGenerationResult,
  AssistanceProviderFailureCategory,
  AssistanceTranscriptSegment,
  ConversationAssistanceService,
} from './assistance/types.js';

export {
  OpenAiAssistanceService,
  createAssistanceError,
  createOpenAiAssistanceService,
  isAssistanceServiceError,
  type OpenAiAssistanceServiceConfig,
} from './assistance/openai-assistance.js';

export { FakeConversationAssistanceService } from './assistance/fake-assistance.js';

export {
  ASSISTANCE_JSON_SCHEMA,
  assistanceModelResultSchema,
  normalizeAssistanceResult,
} from './assistance/result-schema.js';

export { buildAssistanceInput, buildAssistanceInstructions } from './assistance/prompt.js';
