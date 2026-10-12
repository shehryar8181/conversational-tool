import type { IpcMainInvokeEvent } from 'electron';

import type { ScreenVisionUnderstandResult } from '../../shared/types/screen-vision-types.js';
import { screenVisionUnderstandIpcRequestSchema } from '../../shared/validation/screen-vision-schemas.js';
import type { DesktopIpcContext } from '../ipc/register-ipc-handlers.js';
import { IpcValidationError } from '../ipc/ipc-validation.js';
import { mainLogger } from '../lib/logger.js';
import { isTrustedIpcSender } from '../security/sender-validation.js';
import { SCREEN_CAPTURE_MAX_PNG_BYTES } from '../screen-capture/screen-capture-limits.js';
import { understandScreenViaApi } from './screen-vision-api-client.js';

let understandInFlight = false;

function assertTrusted(event: IpcMainInvokeEvent, context: DesktopIpcContext): void {
  if (!isTrustedIpcSender(event.sender, context.getSenderTrustContext())) {
    mainLogger.warn('Rejected screen-vision IPC call from untrusted sender');
    throw new IpcValidationError('Untrusted IPC sender');
  }
}

export function createScreenVisionHandlers(context: DesktopIpcContext) {
  return {
    async understand(
      event: IpcMainInvokeEvent,
      raw: unknown,
    ): Promise<ScreenVisionUnderstandResult> {
      try {
        assertTrusted(event, context);
      } catch (error) {
        if (error instanceof IpcValidationError) {
          return {
            ok: false,
            code: 'failed',
            message: 'Unable to analyze from this window. Restart the desktop app and try again.',
          };
        }
        throw error;
      }

      const parsed = screenVisionUnderstandIpcRequestSchema.safeParse(raw);
      if (!parsed.success) {
        return {
          ok: false,
          code: 'invalid_image',
          message: 'Capture a valid screenshot before analyzing.',
        };
      }

      const request = parsed.data;
      if (request.pngBytes.byteLength > SCREEN_CAPTURE_MAX_PNG_BYTES) {
        return {
          ok: false,
          code: 'image_too_large',
          message: 'Screenshot is too large to analyze. Capture again at a smaller resolution.',
        };
      }

      if (understandInFlight) {
        return {
          ok: false,
          code: 'busy',
          message: 'A screen analysis is already in progress.',
        };
      }

      understandInFlight = true;
      try {
        return await understandScreenViaApi(context.getConfig(), {
          requestId: request.requestId,
          captureId: request.captureId,
          mimeType: request.mimeType,
          width: request.width,
          height: request.height,
          pngBytes: request.pngBytes,
          instruction: request.instruction,
          purpose: request.purpose,
          conversationMode: request.conversationMode,
          responseStyle: request.responseStyle,
          outputLanguage: request.outputLanguage,
        });
      } finally {
        understandInFlight = false;
      }
    },
  };
}

export type ScreenVisionHandlers = ReturnType<typeof createScreenVisionHandlers>;
