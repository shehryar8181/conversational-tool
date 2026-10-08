/**
 * AI provider abstraction boundary.
 * No provider API calls or API keys in M1.
 */

export type AiProviderId = 'openai' | 'gemini' | 'claude' | 'custom';

export interface AiCompletionRequest {
  prompt: string;
  model?: string;
}

export interface AiCompletionResponse {
  provider: AiProviderId;
  content: string;
}

export interface AiProvider {
  readonly id: AiProviderId;
  complete(request: AiCompletionRequest): Promise<AiCompletionResponse>;
}
