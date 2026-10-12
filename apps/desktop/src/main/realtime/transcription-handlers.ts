import type { IpcMainInvokeEvent } from 'electron';
import { z } from 'zod';

import type { DesktopIpcContext } from '../ipc/register-ipc-handlers.js';
import { IpcValidationError } from '../ipc/ipc-validation.js';
import { mainLogger } from '../lib/logger.js';
import {
  setMicrophoneCaptureAllowed,
  setTrustedTranscriptionWebContents,
} from '../security/permission-policy.js';
import { isTrustedIpcSender } from '../security/sender-validation.js';
import { setCriticalDesktopWorkActive } from '../updater/critical-work.js';
import {
  ensureTranscriptionBridge,
  sendTranscriptionAudioChunk,
  startTranscriptionStream,
  stopTranscriptionStream,
} from './transcription-bridge.js';

const startSchema = z
  .object({
    streamId: z.string().uuid(),
    languageHint: z
      .string()
      .min(2)
      .max(16)
      .regex(/^[a-z]{2,3}(-[a-zA-Z0-9]{2,8})?$/)
      .optional(),
  })
  .strict();

const chunkSchema = z
  .object({
    streamId: z.string().uuid(),
    sequence: z.number().int().nonnegative(),
    audioBase64: z.string().min(1).max(12_800),
  })
  .strict();

const stopSchema = z
  .object({
    streamId: z.string().uuid(),
    requestId: z.string().uuid(),
  })
  .strict();

function assertTrusted(event: IpcMainInvokeEvent, context: DesktopIpcContext): void {
  if (!isTrustedIpcSender(event.sender, context.getSenderTrustContext())) {
    mainLogger.warn('Rejected transcription IPC call from untrusted sender');
    throw new IpcValidationError('Untrusted IPC sender');
  }
}

export function createTranscriptionHandlers(context: DesktopIpcContext) {
  return {
    setMicrophoneAllowed: (event: IpcMainInvokeEvent, raw: unknown) => {
      assertTrusted(event, context);
      const allowed = z.boolean().parse(raw);
      const window = context.getPrimaryWindow();
      if (window && !window.isDestroyed()) {
        setTrustedTranscriptionWebContents(window.webContents);
      }
      setMicrophoneCaptureAllowed(allowed);
      return { ok: true as const, allowed };
    },
    start: (event: IpcMainInvokeEvent, raw: unknown) => {
      assertTrusted(event, context);
      const parsed = startSchema.safeParse(raw);
      if (!parsed.success) {
        throw new IpcValidationError('Invalid transcription start request');
      }
      ensureTranscriptionBridge(context.getPrimaryWindow);
      const result = startTranscriptionStream(parsed.data);
      if (result.ok) {
        setCriticalDesktopWorkActive(true);
      }
      return result;
    },
    sendAudioChunk: (event: IpcMainInvokeEvent, raw: unknown) => {
      assertTrusted(event, context);
      const parsed = chunkSchema.safeParse(raw);
      if (!parsed.success) {
        throw new IpcValidationError('Invalid audio chunk');
      }
      return sendTranscriptionAudioChunk(parsed.data);
    },
    stop: (event: IpcMainInvokeEvent, raw: unknown) => {
      assertTrusted(event, context);
      const parsed = stopSchema.safeParse(raw);
      if (!parsed.success) {
        throw new IpcValidationError('Invalid transcription stop request');
      }
      setMicrophoneCaptureAllowed(false);
      setCriticalDesktopWorkActive(false);
      return stopTranscriptionStream(parsed.data);
    },
  };
}
