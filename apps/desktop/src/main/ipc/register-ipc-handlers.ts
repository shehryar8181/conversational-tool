import { ipcMain } from 'electron';

import { mainLogger } from '../lib/logger.js';
import { IpcInvokeChannels } from './ipc-channels.js';
import { IpcValidationError } from './ipc-validation.js';
import { createWindowHandlers, type WindowHandlerContext } from './window-handlers.js';

let registered = false;

export function registerIpcHandlers(context: WindowHandlerContext): void {
  if (registered) {
    return;
  }

  const handlers = createWindowHandlers(context);

  ipcMain.handle(IpcInvokeChannels.applicationGetInfo, wrap(handlers.getApplicationInfo));
  ipcMain.handle(IpcInvokeChannels.windowMinimize, wrap(handlers.minimize));
  ipcMain.handle(IpcInvokeChannels.windowClose, wrap(handlers.close));
  ipcMain.handle(IpcInvokeChannels.windowSetAlwaysOnTop, wrap(handlers.setAlwaysOnTop));
  ipcMain.handle(IpcInvokeChannels.windowGetState, wrap(handlers.getState));

  registered = true;
  mainLogger.info('Registered desktop IPC handlers');
}

export function resetIpcRegistrationForTests(): void {
  registered = false;
  for (const channel of Object.values(IpcInvokeChannels)) {
    ipcMain.removeHandler(channel);
  }
}

function wrap<TArgs extends unknown[], TResult>(
  handler: (event: Electron.IpcMainInvokeEvent, ...args: TArgs) => TResult,
) {
  return async (event: Electron.IpcMainInvokeEvent, ...args: TArgs): Promise<TResult> => {
    try {
      return await handler(event, ...args);
    } catch (error) {
      if (error instanceof IpcValidationError) {
        throw new Error(error.message);
      }
      mainLogger.error('IPC handler failed', {
        reason: error instanceof Error ? error.message : 'unknown',
      });
      throw new Error('Window operation failed');
    }
  };
}
