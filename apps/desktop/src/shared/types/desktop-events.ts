import type { RealtimeClientSnapshot, ServerToClientMessage } from '@project/realtime';

import type { DesktopAuthSnapshot } from './auth-types.js';
import type { DesktopScreenChangeSnapshot } from './screen-change-types.js';
import type { DesktopUpdaterSnapshot } from './updater-types.js';
import type { WindowStateSnapshot } from './window-types.js';

export const DESKTOP_EVENT_WINDOW_STATE_CHANGED = 'desktop:window:state-changed' as const;
export const DESKTOP_EVENT_AUTH_STATE_CHANGED = 'desktop:auth:state-changed' as const;
export const DESKTOP_EVENT_REALTIME_STATE_CHANGED = 'desktop:realtime:state-changed' as const;
export const DESKTOP_EVENT_TRANSCRIPTION_MESSAGE = 'desktop:transcription:message' as const;
export const DESKTOP_EVENT_ASSISTANCE_MESSAGE = 'desktop:assistance:message' as const;
export const DESKTOP_EVENT_SCREEN_CHANGE_STATE = 'desktop:screen-change:state' as const;
export const DESKTOP_EVENT_UPDATER_STATE_CHANGED = 'desktop:updater:state-changed' as const;

export type DesktopEventName =
  | typeof DESKTOP_EVENT_WINDOW_STATE_CHANGED
  | typeof DESKTOP_EVENT_AUTH_STATE_CHANGED
  | typeof DESKTOP_EVENT_REALTIME_STATE_CHANGED
  | typeof DESKTOP_EVENT_TRANSCRIPTION_MESSAGE
  | typeof DESKTOP_EVENT_ASSISTANCE_MESSAGE
  | typeof DESKTOP_EVENT_SCREEN_CHANGE_STATE
  | typeof DESKTOP_EVENT_UPDATER_STATE_CHANGED;

export type DesktopTranscriptionProtocolMessage = Extract<
  ServerToClientMessage,
  | { type: 'transcription.ready' }
  | { type: 'transcript.partial' }
  | { type: 'transcript.final' }
  | { type: 'transcription.stopped' }
  | { type: 'transcription.error' }
>;

export type DesktopAssistanceProtocolMessage = Extract<
  ServerToClientMessage,
  | { type: 'assistance.status' }
  | { type: 'assistance.suggestion' }
  | { type: 'assistance.suggestion_delta' }
  | { type: 'assistance.skipped' }
  | { type: 'assistance.error' }
>;

export type DesktopEventPayloadMap = {
  [DESKTOP_EVENT_WINDOW_STATE_CHANGED]: WindowStateSnapshot;
  [DESKTOP_EVENT_AUTH_STATE_CHANGED]: DesktopAuthSnapshot;
  [DESKTOP_EVENT_REALTIME_STATE_CHANGED]: RealtimeClientSnapshot;
  [DESKTOP_EVENT_TRANSCRIPTION_MESSAGE]: DesktopTranscriptionProtocolMessage;
  [DESKTOP_EVENT_ASSISTANCE_MESSAGE]: DesktopAssistanceProtocolMessage;
  [DESKTOP_EVENT_SCREEN_CHANGE_STATE]: DesktopScreenChangeSnapshot;
  [DESKTOP_EVENT_UPDATER_STATE_CHANGED]: DesktopUpdaterSnapshot;
};
