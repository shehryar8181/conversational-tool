import type { IpcMainInvokeEvent } from 'electron';
import { z } from 'zod';

import type { DesktopIpcContext } from '../ipc/register-ipc-handlers.js';
import { IpcValidationError } from '../ipc/ipc-validation.js';
import { isTrustedIpcSender } from '../security/sender-validation.js';
import { mainLogger } from '../lib/logger.js';
import {
  analyzeResumeImport,
  confirmResumeImport,
  discardResumeImport,
  getPendingResumeImport,
  updateResumeImportDraft,
  uploadResumeImport,
} from './resume-import-api-client.js';

function assertTrusted(event: IpcMainInvokeEvent, context: DesktopIpcContext): void {
  if (!isTrustedIpcSender(event.sender, context.getSenderTrustContext())) {
    mainLogger.warn('Rejected resume-import IPC call from untrusted sender');
    throw new IpcValidationError('Untrusted IPC sender');
  }
}

/** Mirrors API createResumeImportSchema base64 ceiling (≈5 MiB decoded). */
const MAX_RESUME_CONTENT_BASE64_CHARS = 12 * 1024 * 1024;

const uploadSchema = z
  .object({
    filename: z.string().min(1).max(255),
    contentBase64: z.string().min(1).max(MAX_RESUME_CONTENT_BASE64_CHARS),
    declaredMimeType: z.string().max(120).optional(),
  })
  .strict();

const importIdSchema = z.object({ importId: z.string().uuid() }).strict();

const draftSchema = z.record(z.string(), z.unknown());

export function createResumeImportHandlers(context: DesktopIpcContext) {
  return {
    upload: async (event: IpcMainInvokeEvent, raw: unknown) => {
      assertTrusted(event, context);
      const parsed = uploadSchema.safeParse(raw);
      if (!parsed.success) {
        throw new IpcValidationError('Invalid resume upload payload');
      }
      return uploadResumeImport(context.getConfig(), parsed.data);
    },
    getPending: async (event: IpcMainInvokeEvent) => {
      assertTrusted(event, context);
      return getPendingResumeImport(context.getConfig());
    },
    analyze: async (event: IpcMainInvokeEvent, raw: unknown) => {
      assertTrusted(event, context);
      const parsed = importIdSchema.safeParse(raw);
      if (!parsed.success) {
        throw new IpcValidationError('Invalid resume import id');
      }
      return analyzeResumeImport(context.getConfig(), parsed.data.importId);
    },
    updateDraft: async (event: IpcMainInvokeEvent, raw: unknown) => {
      assertTrusted(event, context);
      const parsed = z
        .object({
          importId: z.string().uuid(),
          draft: draftSchema,
        })
        .strict()
        .safeParse(raw);
      if (!parsed.success) {
        throw new IpcValidationError('Invalid resume draft payload');
      }
      return updateResumeImportDraft(
        context.getConfig(),
        parsed.data.importId,
        parsed.data.draft as never,
      );
    },
    confirm: async (event: IpcMainInvokeEvent, raw: unknown) => {
      assertTrusted(event, context);
      const parsed = z
        .object({
          importId: z.string().uuid(),
          draft: draftSchema,
          acceptedOverwriteFields: z.array(z.string()).max(32).optional(),
        })
        .strict()
        .safeParse(raw);
      if (!parsed.success) {
        throw new IpcValidationError('Invalid resume confirm payload');
      }
      return confirmResumeImport(
        context.getConfig(),
        parsed.data.importId,
        parsed.data.draft as never,
        parsed.data.acceptedOverwriteFields,
      );
    },
    discard: async (event: IpcMainInvokeEvent, raw: unknown) => {
      assertTrusted(event, context);
      const parsed = importIdSchema.safeParse(raw);
      if (!parsed.success) {
        throw new IpcValidationError('Invalid resume import id');
      }
      return discardResumeImport(context.getConfig(), parsed.data.importId);
    },
  };
}
