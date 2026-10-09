import OpenAI from 'openai';

import { createAiProviderError } from './errors.js';

export interface OpenAiClientOptions {
  readonly apiKey: string;
  readonly requestTimeoutMs: number;
  /** Injected in tests; production omits this. */
  readonly client?: OpenAI;
}

/**
 * Shared OpenAI SDK client construction for text adapters.
 * Transcription uses a separate WebSocket path and does not share this client.
 */
export function createOpenAiSdkClient(options: OpenAiClientOptions): OpenAI {
  if (!options.apiKey.trim()) {
    throw createAiProviderError('missing_configuration');
  }
  if (options.client) {
    return options.client;
  }
  return new OpenAI({
    apiKey: options.apiKey,
    timeout: options.requestTimeoutMs,
    maxRetries: 0,
  });
}
