export type {
  AiCompletionRequest,
  AiCompletionResponse,
  AiProvider,
  AiProviderId,
  StructuredOutputSchema,
  TextGenerationRequest,
  TextGenerationResponse,
  TextGenerationStatus,
  TextModelProvider,
  TextOutputFormat,
  TextProviderId,
  TextTokenUsage,
} from './provider-types.js';

export { TEXT_PROVIDER_IDS } from './provider-types.js';

export type { AiProviderFailureCategory, AiProviderError } from './provider/errors.js';
export {
  createAiProviderError,
  isAiProviderError,
  isRetryableCategory,
  normalizeProviderFailure,
} from './provider/errors.js';

export { TEXT_GENERATION_BOUNDS } from './provider/bounds.js';

export {
  createTextModelProvider,
  isSupportedTextProviderId,
  type TextModelProviderFactoryConfig,
} from './provider/registry.js';

export {
  OpenAiTextProvider,
  createOpenAiTextProvider,
  validateTextGenerationRequest,
  type OpenAiTextProviderConfig,
} from './provider/openai-text-provider.js';

export { createOpenAiSdkClient, type OpenAiClientOptions } from './provider/openai-client.js';

export { FakeTextModelProvider } from './provider/fake-text-provider.js';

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
  createConversationAssistanceService,
  createOpenAiAssistanceService,
  isAssistanceServiceError,
  type ConversationAssistanceServiceConfig,
  type OpenAiAssistanceServiceConfig,
} from './assistance/openai-assistance.js';

export { FakeConversationAssistanceService } from './assistance/fake-assistance.js';

export {
  ASSISTANCE_JSON_SCHEMA,
  assistanceModelResultSchema,
  normalizeAssistanceResult,
} from './assistance/result-schema.js';

export { buildAssistanceInput, buildAssistanceInstructions } from './assistance/prompt.js';
