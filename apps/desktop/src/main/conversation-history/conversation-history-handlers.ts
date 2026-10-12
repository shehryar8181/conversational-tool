import type { IpcMainInvokeEvent } from 'electron';

import type { DesktopIpcContext } from '../ipc/register-ipc-handlers.js';
import { IpcValidationError } from '../ipc/ipc-validation.js';
import { isTrustedIpcSender } from '../security/sender-validation.js';
import { mainLogger } from '../lib/logger.js';
import {
  desktopConversationHistoryListSchema,
  desktopConversationHistorySessionIdSchema,
  desktopEndConversationHistorySessionSchema,
  desktopEnsureConversationHistorySessionSchema,
  desktopRecordConversationHistoryTurnSchema,
} from '../../shared/validation/conversation-history-schemas.js';
import {
  deleteConversationHistorySession,
  endConversationHistorySession,
  ensureConversationHistorySession,
  getConversationHistoryDetail,
  listConversationHistory,
  recordConversationHistoryTurn,
} from './conversation-history-api-client.js';

function assertTrusted(event: IpcMainInvokeEvent, context: DesktopIpcContext): void {
  if (!isTrustedIpcSender(event.sender, context.getSenderTrustContext())) {
    mainLogger.warn('Rejected conversation-history IPC call from untrusted sender');
    throw new IpcValidationError('Untrusted IPC sender');
  }
}

export function createConversationHistoryHandlers(context: DesktopIpcContext) {
  return {
    list: async (event: IpcMainInvokeEvent, raw: unknown) => {
      assertTrusted(event, context);
      const parsed = desktopConversationHistoryListSchema.safeParse(raw ?? {});
      if (!parsed.success) {
        throw new IpcValidationError('Invalid conversation history list request');
      }
      return listConversationHistory(context.getConfig(), parsed.data);
    },
    get: async (event: IpcMainInvokeEvent, raw: unknown) => {
      assertTrusted(event, context);
      const parsed = desktopConversationHistorySessionIdSchema.safeParse(raw);
      if (!parsed.success) {
        throw new IpcValidationError('Invalid conversation history detail request');
      }
      return getConversationHistoryDetail(context.getConfig(), parsed.data.sessionId);
    },
    ensureSession: async (event: IpcMainInvokeEvent, raw: unknown) => {
      assertTrusted(event, context);
      const parsed = desktopEnsureConversationHistorySessionSchema.safeParse(raw);
      if (!parsed.success) {
        throw new IpcValidationError('Invalid ensure conversation history session request');
      }
      return ensureConversationHistorySession(context.getConfig(), parsed.data);
    },
    endSession: async (event: IpcMainInvokeEvent, raw: unknown) => {
      assertTrusted(event, context);
      const parsed = desktopEndConversationHistorySessionSchema.safeParse(raw);
      if (!parsed.success) {
        throw new IpcValidationError('Invalid end conversation history session request');
      }
      return endConversationHistorySession(context.getConfig(), parsed.data);
    },
    recordTurn: async (event: IpcMainInvokeEvent, raw: unknown) => {
      assertTrusted(event, context);
      const parsed = desktopRecordConversationHistoryTurnSchema.safeParse(raw);
      if (!parsed.success) {
        throw new IpcValidationError('Invalid record conversation history turn request');
      }
      return recordConversationHistoryTurn(context.getConfig(), parsed.data);
    },
    delete: async (event: IpcMainInvokeEvent, raw: unknown) => {
      assertTrusted(event, context);
      const parsed = desktopConversationHistorySessionIdSchema.safeParse(raw);
      if (!parsed.success) {
        throw new IpcValidationError('Invalid delete conversation history request');
      }
      return deleteConversationHistorySession(context.getConfig(), parsed.data.sessionId);
    },
  };
}
