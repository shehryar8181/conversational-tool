import type { BrowserWindow, IpcMainInvokeEvent } from 'electron';

import { DESKTOP_EVENT_WINDOW_STATE_CHANGED } from '../../shared/types/desktop-events.js';
import type { WindowStateSnapshot } from '../../shared/types/window-types.js';
import { mainLogger } from '../lib/logger.js';
import { getApplicationInfo } from '../services/application-info-service.js';
import type { SenderTrustContext } from '../security/sender-validation.js';
import { isTrustedIpcSender } from '../security/sender-validation.js';
import {
  capturePersistedSettings,
  captureWindowState,
  savePersistedWindowSettings,
} from '../windows/window-state.js';
import { assertNoPayload, IpcValidationError, parseAlwaysOnTopPayload } from './ipc-validation.js';

export interface WindowHandlerContext {
  readonly getPrimaryWindow: () => BrowserWindow | null;
  readonly getSenderTrustContext: () => SenderTrustContext;
  readonly userDataPath: string;
}

export function createWindowHandlers(context: WindowHandlerContext) {
  return {
    getApplicationInfo: (event: IpcMainInvokeEvent, payload?: unknown) => {
      assertTrusted(event, context);
      assertNoPayload(payload);
      return getApplicationInfo();
    },
    minimize: (event: IpcMainInvokeEvent, payload?: unknown) => {
      const window = requirePrimaryWindow(event, context);
      assertNoPayload(payload);
      window.minimize();
    },
    close: (event: IpcMainInvokeEvent, payload?: unknown) => {
      const window = requirePrimaryWindow(event, context);
      assertNoPayload(payload);
      window.close();
    },
    setAlwaysOnTop: (event: IpcMainInvokeEvent, payload: unknown): WindowStateSnapshot => {
      const window = requirePrimaryWindow(event, context);
      const enabled = parseAlwaysOnTopPayload(payload);
      window.setAlwaysOnTop(enabled);
      const state = captureWindowState(window);
      persistSettings(context, window);
      emitState(window, state);
      return state;
    },
    getState: (event: IpcMainInvokeEvent, payload?: unknown): WindowStateSnapshot => {
      const window = requirePrimaryWindow(event, context);
      assertNoPayload(payload);
      return captureWindowState(window);
    },
  };
}

export function attachWindowStateEmitters(
  window: BrowserWindow,
  onState: (state: WindowStateSnapshot) => void,
): () => void {
  const emit = () => {
    if (window.isDestroyed()) {
      return;
    }
    onState(captureWindowState(window));
  };

  window.on('show', emit);
  window.on('hide', emit);
  window.on('minimize', emit);
  window.on('restore', emit);
  window.on('maximize', emit);
  window.on('unmaximize', emit);
  window.on('resize', emit);
  window.on('move', emit);

  return () => {
    window.removeListener('show', emit);
    window.removeListener('hide', emit);
    window.removeListener('minimize', emit);
    window.removeListener('restore', emit);
    window.removeListener('maximize', emit);
    window.removeListener('unmaximize', emit);
    window.removeListener('resize', emit);
    window.removeListener('move', emit);
  };
}

function requirePrimaryWindow(
  event: IpcMainInvokeEvent,
  context: WindowHandlerContext,
): BrowserWindow {
  assertTrusted(event, context);
  const window = context.getPrimaryWindow();
  if (!window || window.isDestroyed()) {
    throw new IpcValidationError('Primary window is unavailable');
  }
  return window;
}

function assertTrusted(event: IpcMainInvokeEvent, context: WindowHandlerContext): void {
  if (!isTrustedIpcSender(event.sender, context.getSenderTrustContext())) {
    mainLogger.warn('Rejected IPC call from untrusted sender');
    throw new IpcValidationError('Untrusted IPC sender');
  }
}

function persistSettings(context: WindowHandlerContext, window: BrowserWindow): void {
  try {
    savePersistedWindowSettings(context.userDataPath, capturePersistedSettings(window));
  } catch (error) {
    mainLogger.warn('Failed to persist window settings', {
      reason: error instanceof Error ? error.message : 'unknown',
    });
  }
}

function emitState(window: BrowserWindow, state: WindowStateSnapshot): void {
  if (window.isDestroyed()) {
    return;
  }
  window.webContents.send(DESKTOP_EVENT_WINDOW_STATE_CHANGED, state);
}
