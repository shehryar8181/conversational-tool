/**
 * OpenAI-backed conversation assistance (M15), now routed through the M16 text provider.
 * Prefer createConversationAssistanceService + createTextModelProvider for new wiring.
 */
export {
  createAssistanceError,
  createConversationAssistanceService,
  createOpenAiAssistanceService,
  isAssistanceServiceError,
  type ConversationAssistanceServiceConfig,
  type OpenAiAssistanceServiceConfig,
} from './assistance-service.js';

import {
  createOpenAiAssistanceService,
  type OpenAiAssistanceServiceConfig,
} from './assistance-service.js';
import type { ConversationAssistanceService } from './types.js';

/** Compatibility class wrapper around createOpenAiAssistanceService. */
export class OpenAiAssistanceService implements ConversationAssistanceService {
  private readonly inner: ConversationAssistanceService;

  constructor(config: OpenAiAssistanceServiceConfig) {
    this.inner = createOpenAiAssistanceService(config);
  }

  generate(
    ...args: Parameters<ConversationAssistanceService['generate']>
  ): ReturnType<ConversationAssistanceService['generate']> {
    return this.inner.generate(...args);
  }
}
