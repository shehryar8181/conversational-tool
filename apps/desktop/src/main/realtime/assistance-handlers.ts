import { clipboard, type IpcMainInvokeEvent } from 'electron';
import { z } from 'zod';

import {
  ASSISTANCE_CONVERSATION_MODES,
  ASSISTANCE_LANGUAGE_PRESETS,
  ASSISTANCE_MAX_CUSTOM_LANGUAGE_LENGTH,
  ASSISTANCE_RESPONSE_STYLES,
} from '@project/realtime';

import type { DesktopIpcContext } from '../ipc/register-ipc-handlers.js';
import { IpcValidationError } from '../ipc/ipc-validation.js';
import { mainLogger } from '../lib/logger.js';
import { isTrustedIpcSender } from '../security/sender-validation.js';
import {
  configureAssistance,
  ensureAssistanceBridge,
  requestAssistanceSuggestion,
} from './assistance-bridge.js';

const languageSchema = z.union([
  z.enum(ASSISTANCE_LANGUAGE_PRESETS),
  z
    .string()
    .min(2)
    .max(ASSISTANCE_MAX_CUSTOM_LANGUAGE_LENGTH)
    .regex(/^[a-zA-Z][a-zA-Z0-9 _-]{1,31}$/),
]);

const configureSchema = z
  .object({
    streamId: z.string().uuid(),
    automaticEnabled: z.boolean(),
    conversationMode: z.enum(ASSISTANCE_CONVERSATION_MODES),
    responseStyle: z.enum(ASSISTANCE_RESPONSE_STYLES),
    outputLanguage: languageSchema,
    disclosureAcknowledged: z.boolean(),
  })
  .strict();

const requestSchema = z
  .object({
    streamId: z.string().uuid(),
    requestId: z.string().uuid(),
    instruction: z.string().trim().min(1).max(1_500).optional(),
  })
  .strict();

function assertTrusted(event: IpcMainInvokeEvent, context: DesktopIpcContext): void {
  if (!isTrustedIpcSender(event.sender, context.getSenderTrustContext())) {
    mainLogger.warn('Rejected assistance IPC call from untrusted sender');
    throw new IpcValidationError('Untrusted IPC sender');
  }
}

export function createAssistanceHandlers(context: DesktopIpcContext) {
  return {
    configure: (event: IpcMainInvokeEvent, raw: unknown) => {
      assertTrusted(event, context);
      const parsed = configureSchema.safeParse(raw);
      if (!parsed.success) {
        throw new IpcValidationError('Invalid assistance configuration');
      }
      ensureAssistanceBridge(context.getPrimaryWindow);
      return configureAssistance(parsed.data);
    },
    request: (event: IpcMainInvokeEvent, raw: unknown) => {
      assertTrusted(event, context);
      const parsed = requestSchema.safeParse(raw);
      if (!parsed.success) {
        throw new IpcValidationError('Invalid assistance request');
      }
      ensureAssistanceBridge(context.getPrimaryWindow);
      return requestAssistanceSuggestion(parsed.data);
    },
    copyText: (event: IpcMainInvokeEvent, raw: unknown) => {
      assertTrusted(event, context);
      const text = z.string().min(1).max(4_000).parse(raw);
      clipboard.writeText(text);
      return { ok: true as const };
    },
  };
}
