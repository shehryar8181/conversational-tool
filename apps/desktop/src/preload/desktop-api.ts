import { ipcRenderer } from 'electron';

import type { ApplicationInfo, DesktopAPI } from '../shared/types/desktop-api.js';
import type { WindowStateSnapshot } from '../shared/types/window-types.js';
import { IpcInvokeChannels } from '../shared/ipc/ipc-channels.js';
import { subscribeToDesktopEvent } from './event-subscriptions.js';
import { DESKTOP_EVENT_WINDOW_STATE_CHANGED } from '../shared/types/desktop-events.js';

export function createDesktopApi(): DesktopAPI {
  return {
    getApplicationInfo: () =>
      ipcRenderer.invoke(IpcInvokeChannels.applicationGetInfo) as Promise<ApplicationInfo>,
    windowControls: {
      minimize: () => ipcRenderer.invoke(IpcInvokeChannels.windowMinimize) as Promise<void>,
      close: () => ipcRenderer.invoke(IpcInvokeChannels.windowClose) as Promise<void>,
      setAlwaysOnTop: (enabled: boolean) =>
        ipcRenderer.invoke(IpcInvokeChannels.windowSetAlwaysOnTop, {
          enabled,
        }) as Promise<WindowStateSnapshot>,
      getState: () =>
        ipcRenderer.invoke(IpcInvokeChannels.windowGetState) as Promise<WindowStateSnapshot>,
      onStateChanged: (callback) =>
        subscribeToDesktopEvent(DESKTOP_EVENT_WINDOW_STATE_CHANGED, callback),
    },
  };
}
