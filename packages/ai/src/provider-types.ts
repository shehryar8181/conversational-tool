/**
 * Re-exports provider-neutral AI contracts.
 * Implementation lives under `./provider/`.
 */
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
} from './provider/types.js';

export { TEXT_PROVIDER_IDS } from './provider/types.js';
