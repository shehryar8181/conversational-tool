import type { BrowserWindow } from 'electron';
import { randomUUID } from 'node:crypto';

import {
  TRANSCRIPTION_AUDIO_ENCODING,
  TRANSCRIPTION_CHANNEL_COUNT,
  TRANSCRIPTION_SAMPLE_RATE_HZ,
  createAudioChunkMessage,
  createTranscriptionStartMessage,
  createTranscriptionStopMessage,
  type ServerToClientMessage,
} from '@project/realtime';

import { DESKTOP_EVENT_TRANSCRIPTION_MESSAGE } from '../../shared/types/desktop-events.js';
import type {
  TranscriptionAudioChunkRequest,
  TranscriptionStartRequest,
  TranscriptionStopRequest,
} from '../../shared/types/transcription-types.js';
import { getRealtimeClient } from './realtime-manager.js';

let protocolUnsubscribe: (() => void) | null = null;

export function ensureTranscriptionBridge(getPrimaryWindow: () => BrowserWindow | null): void {
  if (protocolUnsubscribe) {
    return;
  }
  const client = getRealtimeClient();
  if (!client) {
    return;
  }
  protocolUnsubscribe = client.subscribeProtocol((message) => {
    if (!isTranscriptionProtocolMessage(message)) {
      return;
    }
    const window = getPrimaryWindow();
    if (!window || window.isDestroyed()) {
      return;
    }
    window.webContents.send(DESKTOP_EVENT_TRANSCRIPTION_MESSAGE, message);
  });
}

export function disposeTranscriptionBridge(): void {
  protocolUnsubscribe?.();
  protocolUnsubscribe = null;
}

export function startTranscriptionStream(request: TranscriptionStartRequest): {
  ok: boolean;
  message?: string;
} {
  const client = getRealtimeClient();
  if (!client || client.getSnapshot().phase !== 'connected') {
    return { ok: false, message: 'Realtime connection is not ready.' };
  }
  const sent = client.send(
    createTranscriptionStartMessage({
      streamId: request.streamId,
      audioFormat: {
        encoding: TRANSCRIPTION_AUDIO_ENCODING,
        sampleRateHz: TRANSCRIPTION_SAMPLE_RATE_HZ,
        channelCount: TRANSCRIPTION_CHANNEL_COUNT,
      },
      languageHint: request.languageHint,
    }),
  );
  return sent ? { ok: true } : { ok: false, message: 'Failed to send transcription start.' };
}

export function sendTranscriptionAudioChunk(request: TranscriptionAudioChunkRequest): {
  ok: boolean;
  message?: string;
} {
  const client = getRealtimeClient();
  if (!client || client.getSnapshot().phase !== 'connected') {
    return { ok: false, message: 'Realtime connection is not ready.' };
  }
  const sent = client.send(
    createAudioChunkMessage({
      streamId: request.streamId,
      sequence: request.sequence,
      encoding: TRANSCRIPTION_AUDIO_ENCODING,
      sampleRateHz: TRANSCRIPTION_SAMPLE_RATE_HZ,
      channelCount: TRANSCRIPTION_CHANNEL_COUNT,
      audioBase64: request.audioBase64,
    }),
  );
  return sent ? { ok: true } : { ok: false, message: 'Failed to send audio chunk.' };
}

export function stopTranscriptionStream(request: TranscriptionStopRequest): {
  ok: boolean;
  message?: string;
} {
  const client = getRealtimeClient();
  if (!client) {
    return { ok: true };
  }
  if (client.getSnapshot().phase !== 'connected') {
    return { ok: true };
  }
  const sent = client.send(
    createTranscriptionStopMessage({
      streamId: request.streamId,
      requestId: request.requestId || randomUUID(),
    }),
  );
  return sent ? { ok: true } : { ok: false, message: 'Failed to send transcription stop.' };
}

function isTranscriptionProtocolMessage(message: ServerToClientMessage): boolean {
  return (
    message.type === 'transcription.ready' ||
    message.type === 'transcript.partial' ||
    message.type === 'transcript.final' ||
    message.type === 'transcription.stopped' ||
    message.type === 'transcription.error'
  );
}
