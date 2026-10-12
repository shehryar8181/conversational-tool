import { ipcRenderer, type IpcRendererEvent } from 'electron';

import {
  DESKTOP_EVENT_ASSISTANCE_MESSAGE,
  DESKTOP_EVENT_AUTH_STATE_CHANGED,
  DESKTOP_EVENT_REALTIME_STATE_CHANGED,
  DESKTOP_EVENT_SCREEN_CHANGE_STATE,
  DESKTOP_EVENT_TRANSCRIPTION_MESSAGE,
  DESKTOP_EVENT_UPDATER_STATE_CHANGED,
  DESKTOP_EVENT_WINDOW_STATE_CHANGED,
  type DesktopEventName,
  type DesktopEventPayloadMap,
} from '../shared/types/desktop-events.js';

const ALLOWED_EVENTS: ReadonlySet<DesktopEventName> = new Set([
  DESKTOP_EVENT_WINDOW_STATE_CHANGED,
  DESKTOP_EVENT_AUTH_STATE_CHANGED,
  DESKTOP_EVENT_REALTIME_STATE_CHANGED,
  DESKTOP_EVENT_TRANSCRIPTION_MESSAGE,
  DESKTOP_EVENT_ASSISTANCE_MESSAGE,
  DESKTOP_EVENT_SCREEN_CHANGE_STATE,
  DESKTOP_EVENT_UPDATER_STATE_CHANGED,
]);

export function subscribeToDesktopEvent<TEvent extends DesktopEventName>(
  eventName: TEvent,
  callback: (payload: DesktopEventPayloadMap[TEvent]) => void,
): () => void {
  if (!ALLOWED_EVENTS.has(eventName)) {
    throw new Error('Unknown desktop event');
  }

  const listener = (_event: IpcRendererEvent, payload: DesktopEventPayloadMap[TEvent]) => {
    callback(payload);
  };

  ipcRenderer.on(eventName, listener);

  return () => {
    ipcRenderer.removeListener(eventName, listener);
  };
}
