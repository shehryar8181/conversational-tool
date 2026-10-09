import type { DesktopAuthSnapshot } from './auth-types.js';
import type { WindowStateSnapshot } from './window-types.js';

export const DESKTOP_EVENT_WINDOW_STATE_CHANGED = 'desktop:window:state-changed' as const;
export const DESKTOP_EVENT_AUTH_STATE_CHANGED = 'desktop:auth:state-changed' as const;

export type DesktopEventName =
  typeof DESKTOP_EVENT_WINDOW_STATE_CHANGED | typeof DESKTOP_EVENT_AUTH_STATE_CHANGED;

export type DesktopEventPayloadMap = {
  [DESKTOP_EVENT_WINDOW_STATE_CHANGED]: WindowStateSnapshot;
  [DESKTOP_EVENT_AUTH_STATE_CHANGED]: DesktopAuthSnapshot;
};
