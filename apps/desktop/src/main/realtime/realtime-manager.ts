import type { BrowserWindow } from 'electron';

import type { RealtimeClientSnapshot } from '@project/realtime';

import type { DesktopConfig } from '../config/desktop-config.js';
import { setMicrophoneCaptureAllowed } from '../security/permission-policy.js';
import { DESKTOP_EVENT_REALTIME_STATE_CHANGED } from '../../shared/types/desktop-events.js';
import { DesktopRealtimeClient } from './realtime-client.js';
import { disposeTranscriptionBridge, ensureTranscriptionBridge } from './transcription-bridge.js';

let client: DesktopRealtimeClient | null = null;
let unsubscribe: (() => void) | null = null;

export function getRealtimeClient(): DesktopRealtimeClient | null {
  return client;
}

export function ensureRealtimeClient(
  config: DesktopConfig,
  getPrimaryWindow: () => BrowserWindow | null,
): DesktopRealtimeClient {
  if (client) {
    return client;
  }
  client = new DesktopRealtimeClient({ config });
  unsubscribe = client.subscribe((snapshot) => {
    emitRealtimeState(getPrimaryWindow, snapshot);
  });
  ensureTranscriptionBridge(getPrimaryWindow);
  return client;
}

export function startRealtimeIfAuthenticated(
  config: DesktopConfig,
  getPrimaryWindow: () => BrowserWindow | null,
): RealtimeClientSnapshot {
  const runtime = ensureRealtimeClient(config, getPrimaryWindow);
  runtime.start();
  return runtime.getSnapshot();
}

export function stopRealtime(
  reason: 'sign-out' | 'shutdown' | 'session-invalid' | 'manual' = 'manual',
): RealtimeClientSnapshot {
  setMicrophoneCaptureAllowed(false);
  if (!client) {
    return {
      phase: 'idle',
      connectionId: null,
      protocolVersion: null,
      errorCode: null,
      errorMessage: null,
      lastReadyAt: null,
    };
  }
  client.stop(reason);
  return client.getSnapshot();
}

export function disposeRealtimeManager(): void {
  stopRealtime('shutdown');
  disposeTranscriptionBridge();
  unsubscribe?.();
  unsubscribe = null;
  client = null;
}

export function getRealtimeSnapshot(): RealtimeClientSnapshot {
  return (
    client?.getSnapshot() ?? {
      phase: 'idle',
      connectionId: null,
      protocolVersion: null,
      errorCode: null,
      errorMessage: null,
      lastReadyAt: null,
    }
  );
}

function emitRealtimeState(
  getPrimaryWindow: () => BrowserWindow | null,
  snapshot: RealtimeClientSnapshot,
): void {
  const window = getPrimaryWindow();
  if (!window || window.isDestroyed()) {
    return;
  }
  window.webContents.send(DESKTOP_EVENT_REALTIME_STATE_CHANGED, snapshot);
}
