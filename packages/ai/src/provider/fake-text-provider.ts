import { createAiProviderError } from './errors.js';
import type {
  TextGenerationRequest,
  TextGenerationResponse,
  TextGenerationStreamHandlers,
  TextModelProvider,
} from './types.js';

/**
 * Deterministic text provider for unit/integration tests.
 * Never used as a production fallback.
 */
export class FakeTextModelProvider implements TextModelProvider {
  readonly id = 'openai' as const;
  readonly defaultModel: string;
  failWith: Error | null = null;
  /** Ordered failures then success (for fallback tests). */
  failSequence: Error[] = [];
  lastRequest: TextGenerationRequest | null = null;
  requests: TextGenerationRequest[] = [];
  responseText = '{"ok":true}';
  model = 'fake-model';

  constructor(defaultModel = 'fake-model') {
    this.model = defaultModel;
    this.defaultModel = defaultModel;
  }

  async generate(request: TextGenerationRequest): Promise<TextGenerationResponse> {
    this.lastRequest = request;
    this.requests.push(request);
    if (request.abortSignal?.aborted) {
      throw createAiProviderError('cancelled');
    }
    if (this.failSequence.length > 0) {
      throw this.failSequence.shift()!;
    }
    if (this.failWith) {
      throw this.failWith;
    }
    return {
      provider: this.id,
      model: request.model?.trim() || this.model,
      status: 'completed',
      text: this.responseText,
    };
  }

  async generateStream(
    request: TextGenerationRequest,
    handlers?: TextGenerationStreamHandlers,
  ): Promise<TextGenerationResponse> {
    const result = await this.generate(request);
    if (handlers?.onDelta && result.text) {
      handlers.onDelta(result.text);
    }
    return result;
  }
}
