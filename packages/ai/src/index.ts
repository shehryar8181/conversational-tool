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
