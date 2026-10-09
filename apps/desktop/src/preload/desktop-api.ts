import { ipcRenderer } from 'electron';

import type { RealtimeClientSnapshot } from '@project/realtime';

import type {
  ApplicationInfo,
  DesktopAPI,
  DesktopAuthApi,
  DesktopRealtimeApi,
} from '../shared/types/desktop-api.js';
import type { DesktopAuthResult, DesktopSignInRequest } from '../shared/types/auth-types.js';
import type { WindowStateSnapshot } from '../shared/types/window-types.js';
import { IpcInvokeChannels } from '../shared/ipc/ipc-channels.js';
import { subscribeToDesktopEvent } from './event-subscriptions.js';
import {
  DESKTOP_EVENT_AUTH_STATE_CHANGED,
  DESKTOP_EVENT_REALTIME_STATE_CHANGED,
  DESKTOP_EVENT_WINDOW_STATE_CHANGED,
} from '../shared/types/desktop-events.js';

function createAuthApi(): DesktopAuthApi {
  return {
    getSnapshot: () =>
      ipcRenderer.invoke(IpcInvokeChannels.authGetSnapshot) as Promise<DesktopAuthResult>,
    signIn: (request: DesktopSignInRequest) =>
      ipcRenderer.invoke(IpcInvokeChannels.authSignIn, request) as Promise<DesktopAuthResult>,
    signOut: () => ipcRenderer.invoke(IpcInvokeChannels.authSignOut) as Promise<DesktopAuthResult>,
    openExternalPath: (path) =>
      ipcRenderer.invoke(IpcInvokeChannels.authOpenExternal, path) as Promise<{
        ok: boolean;
        message?: string;
      }>,
    onAuthStateChanged: (callback) =>
      subscribeToDesktopEvent(DESKTOP_EVENT_AUTH_STATE_CHANGED, callback),
  };
}

function createRealtimeApi(): DesktopRealtimeApi {
  return {
    getSnapshot: () =>
      ipcRenderer.invoke(IpcInvokeChannels.realtimeGetSnapshot) as Promise<RealtimeClientSnapshot>,
    start: () =>
      ipcRenderer.invoke(IpcInvokeChannels.realtimeStart) as Promise<RealtimeClientSnapshot>,
    stop: () =>
      ipcRenderer.invoke(IpcInvokeChannels.realtimeStop) as Promise<RealtimeClientSnapshot>,
    onStateChanged: (callback) =>
      subscribeToDesktopEvent(DESKTOP_EVENT_REALTIME_STATE_CHANGED, callback),
  };
}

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
    auth: createAuthApi(),
    realtime: createRealtimeApi(),
  };
}
