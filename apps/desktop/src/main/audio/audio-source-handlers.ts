import type { IpcMainInvokeEvent } from 'electron';
import { desktopCapturer } from 'electron';

import type { DesktopAudioApplicationSource } from '../../shared/types/audio-source-types.js';
import { IpcValidationError } from '../ipc/ipc-validation.js';
import type { DesktopIpcContext } from '../ipc/register-ipc-handlers.js';
import { mainLogger } from '../lib/logger.js';
import { isTrustedIpcSender } from '../security/sender-validation.js';
import {
  setLoopbackCaptureAllowed,
  isLoopbackCaptureAllowed,
} from '../security/permission-policy.js';

function assertTrusted(event: IpcMainInvokeEvent, context: DesktopIpcContext): void {
  if (!isTrustedIpcSender(event.sender, context.getSenderTrustContext())) {
    mainLogger.warn('Rejected audio-source IPC call from untrusted sender');
    throw new IpcValidationError('Untrusted IPC sender');
  }
}

export function createAudioSourceHandlers(context: DesktopIpcContext) {
  return {
    async listApplicationSources(event: IpcMainInvokeEvent): Promise<{
      ok: boolean;
      sources: readonly DesktopAudioApplicationSource[];
      systemAudioSupported: boolean;
      message?: string;
    }> {
      assertTrusted(event, context);
      try {
        const sources = await desktopCapturer.getSources({
          types: ['window'],
          fetchWindowIcons: false,
        });
        return {
          ok: true,
          systemAudioSupported: process.platform === 'win32',
          // Window titles are listed for transparency, but isolated app audio is not claimed.
          sources: sources.slice(0, 40).map((source) => ({
            id: source.id,
            name: source.name,
          })),
        };
      } catch {
        return {
          ok: false,
          sources: [],
          systemAudioSupported: process.platform === 'win32',
          message: 'Unable to list application windows.',
        };
      }
    },

    async setLoopbackCaptureAllowed(
      event: IpcMainInvokeEvent,
      allowed: boolean,
    ): Promise<{ ok: boolean; allowed: boolean }> {
      assertTrusted(event, context);
      setLoopbackCaptureAllowed(Boolean(allowed));
      return { ok: true, allowed: isLoopbackCaptureAllowed() };
    },
  };
}

export type AudioSourceHandlers = ReturnType<typeof createAudioSourceHandlers>;
