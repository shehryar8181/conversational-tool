import type { IpcMainInvokeEvent } from 'electron';

import type {
  DesktopUpdaterActionResult,
  DesktopUpdaterCheckResult,
  DesktopUpdaterSnapshot,
} from '../../shared/types/updater-types.js';
import { IpcValidationError } from '../ipc/ipc-validation.js';
import { mainLogger } from '../lib/logger.js';
import { isTrustedIpcSender, type SenderTrustContext } from '../security/sender-validation.js';
import type { DesktopUpdaterService } from './desktop-updater-service.js';

export interface UpdaterHandlerContext {
  readonly getUpdater: () => DesktopUpdaterService | null;
  readonly getSenderTrustContext: () => SenderTrustContext;
}

export function createUpdaterHandlers(context: UpdaterHandlerContext) {
  return {
    getSnapshot(event: IpcMainInvokeEvent): DesktopUpdaterSnapshot {
      assertTrusted(event, context);
      return requireUpdater(context).getSnapshot();
    },
    async check(event: IpcMainInvokeEvent): Promise<DesktopUpdaterCheckResult> {
      assertTrusted(event, context);
      return requireUpdater(context).checkForUpdates();
    },
    async download(event: IpcMainInvokeEvent): Promise<DesktopUpdaterActionResult> {
      assertTrusted(event, context);
      return requireUpdater(context).downloadUpdate();
    },
    install(event: IpcMainInvokeEvent): DesktopUpdaterActionResult {
      assertTrusted(event, context);
      return requireUpdater(context).installUpdate();
    },
  };
}

function assertTrusted(event: IpcMainInvokeEvent, context: UpdaterHandlerContext): void {
  if (!isTrustedIpcSender(event.sender, context.getSenderTrustContext())) {
    mainLogger.warn('Rejected updater IPC call from untrusted sender');
    throw new IpcValidationError('Untrusted IPC sender');
  }
}

function requireUpdater(context: UpdaterHandlerContext): DesktopUpdaterService {
  const updater = context.getUpdater();
  if (!updater) {
    throw new Error('Updater is not initialized.');
  }
  return updater;
}
