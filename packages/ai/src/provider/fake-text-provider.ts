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
  failWith: Error | null = null;
  lastRequest: TextGenerationRequest | null = null;
  responseText = '{"ok":true}';
  model = 'fake-model';

  async generate(request: TextGenerationRequest): Promise<TextGenerationResponse> {
    this.lastRequest = request;
    if (request.abortSignal?.aborted) {
      throw createAiProviderError('cancelled');
    }
    if (this.failWith) {
      throw this.failWith;
    }
    return {
      provider: this.id,
      model: this.model,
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
