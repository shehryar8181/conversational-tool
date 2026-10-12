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
  TextInputImageMimeType,
  TextInputImagePart,
  TextInputPart,
  TextInputTextPart,
  TextModelProvider,
  TextOutputFormat,
  TextProviderId,
  TextTokenUsage,
} from './provider/types.js';

export { TEXT_INPUT_IMAGE_MIME_TYPES, TEXT_PROVIDER_IDS } from './provider/types.js';
