import type { IpcMainInvokeEvent } from 'electron';

import type { RealtimeClientSnapshot } from '@project/realtime';

import type { DesktopConfig } from '../config/desktop-config.js';
import { IpcValidationError } from '../ipc/ipc-validation.js';
import { mainLogger } from '../lib/logger.js';
import type { SenderTrustContext } from '../security/sender-validation.js';
import { isTrustedIpcSender } from '../security/sender-validation.js';
import {
  ensureRealtimeClient,
  getRealtimeSnapshot,
  startRealtimeIfAuthenticated,
  stopRealtime,
} from './realtime-manager.js';
import type { BrowserWindow } from 'electron';

export interface RealtimeHandlerContext {
  readonly getPrimaryWindow: () => BrowserWindow | null;
  readonly getSenderTrustContext: () => SenderTrustContext;
  readonly getConfig: () => DesktopConfig;
}

export function createRealtimeHandlers(context: RealtimeHandlerContext) {
  return {
    getSnapshot: async (event: IpcMainInvokeEvent): Promise<RealtimeClientSnapshot> => {
      assertTrusted(event, context);
      ensureRealtimeClient(context.getConfig(), context.getPrimaryWindow);
      return getRealtimeSnapshot();
    },
    start: async (event: IpcMainInvokeEvent): Promise<RealtimeClientSnapshot> => {
      assertTrusted(event, context);
      return startRealtimeIfAuthenticated(context.getConfig(), context.getPrimaryWindow);
    },
    stop: async (event: IpcMainInvokeEvent): Promise<RealtimeClientSnapshot> => {
      assertTrusted(event, context);
      return stopRealtime('manual');
    },
  };
}

function assertTrusted(event: IpcMainInvokeEvent, context: RealtimeHandlerContext): void {
  if (!isTrustedIpcSender(event.sender, context.getSenderTrustContext())) {
    mainLogger.warn('Rejected realtime IPC call from untrusted sender');
    throw new IpcValidationError('Untrusted IPC sender');
  }
}
