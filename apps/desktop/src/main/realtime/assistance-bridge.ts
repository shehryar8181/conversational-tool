import type { BrowserWindow } from 'electron';

import {
  createAssistanceConfigureMessage,
  createAssistanceRequestMessage,
  type ServerToClientMessage,
} from '@project/realtime';

import { DESKTOP_EVENT_ASSISTANCE_MESSAGE } from '../../shared/types/desktop-events.js';
import type {
  AssistanceConfigureRequest,
  AssistanceRequestRequest,
} from '../../shared/types/assistance-types.js';
import { getRealtimeClient } from './realtime-manager.js';

let protocolUnsubscribe: (() => void) | null = null;

function isAssistanceProtocolMessage(
  message: ServerToClientMessage,
): message is Extract<
  ServerToClientMessage,
  | { type: 'assistance.status' }
  | { type: 'assistance.suggestion' }
  | { type: 'assistance.skipped' }
  | { type: 'assistance.error' }
> {
  return (
    message.type === 'assistance.status' ||
    message.type === 'assistance.suggestion' ||
    message.type === 'assistance.skipped' ||
    message.type === 'assistance.error'
  );
}

export function ensureAssistanceBridge(getPrimaryWindow: () => BrowserWindow | null): void {
  if (protocolUnsubscribe) {
    return;
  }
  const client = getRealtimeClient();
  if (!client) {
    return;
  }
  protocolUnsubscribe = client.subscribeProtocol((message) => {
    if (!isAssistanceProtocolMessage(message)) {
      return;
    }
    const window = getPrimaryWindow();
    if (!window || window.isDestroyed()) {
      return;
    }
    window.webContents.send(DESKTOP_EVENT_ASSISTANCE_MESSAGE, message);
  });
}

export function disposeAssistanceBridge(): void {
  protocolUnsubscribe?.();
  protocolUnsubscribe = null;
}

export function configureAssistance(request: AssistanceConfigureRequest): {
  ok: boolean;
  message?: string;
} {
  const client = getRealtimeClient();
  if (!client || client.getSnapshot().phase !== 'connected') {
    return { ok: false, message: 'Realtime connection is not ready.' };
  }
  const sent = client.send(
    createAssistanceConfigureMessage({
      streamId: request.streamId,
      automaticEnabled: request.automaticEnabled,
      conversationMode: request.conversationMode,
      responseStyle: request.responseStyle,
      outputLanguage: request.outputLanguage,
      disclosureAcknowledged: request.disclosureAcknowledged,
      ...(request.screenContextSummary !== undefined
        ? { screenContextSummary: request.screenContextSummary }
        : {}),
    }),
  );
  return sent ? { ok: true } : { ok: false, message: 'Failed to send assistance configuration.' };
}

export function requestAssistanceSuggestion(request: AssistanceRequestRequest): {
  ok: boolean;
  message?: string;
} {
  const client = getRealtimeClient();
  if (!client || client.getSnapshot().phase !== 'connected') {
    return { ok: false, message: 'Realtime connection is not ready.' };
  }
  const sent = client.send(
    createAssistanceRequestMessage({
      streamId: request.streamId,
      requestId: request.requestId,
      instruction: request.instruction,
    }),
  );
  return sent ? { ok: true } : { ok: false, message: 'Failed to send assistance request.' };
}
