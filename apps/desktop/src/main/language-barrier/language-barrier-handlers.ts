import type { IpcMainInvokeEvent } from 'electron';

import type {
  LanguageBarrierSuggestReplyResult,
  LanguageBarrierTranslateResult,
} from '../../shared/types/language-barrier-types.js';
import {
  languageBarrierSuggestReplyIpcRequestSchema,
  languageBarrierTranslateIpcRequestSchema,
} from '../../shared/validation/language-barrier-schemas.js';
import type { DesktopIpcContext } from '../ipc/register-ipc-handlers.js';
import { IpcValidationError } from '../ipc/ipc-validation.js';
import { mainLogger } from '../lib/logger.js';
import { isTrustedIpcSender } from '../security/sender-validation.js';
import { suggestReplyViaApi, translateViaApi } from './language-barrier-api-client.js';

let translateInFlight = 0;
const MAX_CONCURRENT_TRANSLATE = 2;

function assertTrusted(event: IpcMainInvokeEvent, context: DesktopIpcContext): void {
  if (!isTrustedIpcSender(event.sender, context.getSenderTrustContext())) {
    mainLogger.warn('Rejected language-barrier IPC call from untrusted sender');
    throw new IpcValidationError('Untrusted IPC sender');
  }
}

export function createLanguageBarrierHandlers(context: DesktopIpcContext) {
  return {
    async translate(
      event: IpcMainInvokeEvent,
      raw: unknown,
    ): Promise<LanguageBarrierTranslateResult> {
      try {
        assertTrusted(event, context);
      } catch (error) {
        if (error instanceof IpcValidationError) {
          return {
            ok: false,
            code: 'failed',
            message: 'Unable to translate from this window. Restart the desktop app and try again.',
          };
        }
        throw error;
      }

      const parsed = languageBarrierTranslateIpcRequestSchema.safeParse(raw);
      if (!parsed.success) {
        return {
          ok: false,
          code: 'invalid_request',
          message: 'Translation request is missing required fields or an invalid language pair.',
        };
      }

      if (translateInFlight >= MAX_CONCURRENT_TRANSLATE) {
        return {
          ok: false,
          code: 'busy',
          message: 'A translation is already in progress. Wait a moment and try again.',
        };
      }

      translateInFlight += 1;
      try {
        return await translateViaApi(context.getConfig(), parsed.data);
      } finally {
        translateInFlight -= 1;
      }
    },

    async suggestReply(
      event: IpcMainInvokeEvent,
      raw: unknown,
    ): Promise<LanguageBarrierSuggestReplyResult> {
      try {
        assertTrusted(event, context);
      } catch (error) {
        if (error instanceof IpcValidationError) {
          return {
            ok: false,
            code: 'failed',
            message:
              'Unable to suggest a reply from this window. Restart the desktop app and try again.',
          };
        }
        throw error;
      }

      const parsed = languageBarrierSuggestReplyIpcRequestSchema.safeParse(raw);
      if (!parsed.success) {
        return {
          ok: false,
          code: 'invalid_request',
          message: 'Suggested reply request is missing required fields or an invalid language.',
        };
      }

      return suggestReplyViaApi(context.getConfig(), parsed.data);
    },
  };
}

export type LanguageBarrierHandlers = ReturnType<typeof createLanguageBarrierHandlers>;
