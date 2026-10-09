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
  LiveTranscriptionSessionOptions,
} from './transcription/types.js';

export {
  OpenAiRealtimeTranscriptionProvider,
  createOpenAiRealtimeTranscriptionProvider,
  type OpenAiRealtimeTranscriptionConfig,
} from './transcription/openai-realtime-transcription.js';

export { FakeLiveTranscriptionProvider } from './transcription/fake-transcription-provider.js';
