import type OpenAI from 'openai';

import { createAiProviderError } from './errors.js';
import { createOpenAiTextProvider } from './openai-text-provider.js';
import { TEXT_PROVIDER_IDS, type TextModelProvider, type TextProviderId } from './types.js';

export interface TextModelProviderFactoryConfig {
  readonly provider: TextProviderId;
  readonly apiKey: string;
  readonly model: string;
  readonly requestTimeoutMs: number;
  /** Test injection only. */
  readonly client?: OpenAI;
}

export function isSupportedTextProviderId(value: string): value is TextProviderId {
  return (TEXT_PROVIDER_IDS as readonly string[]).includes(value);
}

/**
 * Central factory for text-model providers.
 * Feature modules must not construct provider clients independently.
 */
export function createTextModelProvider(config: TextModelProviderFactoryConfig): TextModelProvider {
  if (!isSupportedTextProviderId(config.provider)) {
    throw createAiProviderError('missing_configuration');
  }

  switch (config.provider) {
    case 'openai':
      return createOpenAiTextProvider({
        apiKey: config.apiKey,
        model: config.model,
        requestTimeoutMs: config.requestTimeoutMs,
        client: config.client,
      });
    default: {
      const _exhaustive: never = config.provider;
      throw createAiProviderError('missing_configuration', { cause: _exhaustive });
    }
  }
}
