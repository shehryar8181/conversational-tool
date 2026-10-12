import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  TRANSCRIPTION_MAX_VISIBLE_SEGMENTS,
  bytesToBase64,
  toTranscriptionLanguageHint,
  type RealtimeClientSnapshot,
} from '@project/realtime/browser';

import type { DesktopAudioSourceSnapshot } from '../../../../shared/types/audio-source-types.js';
import type { DesktopAPI } from '../../../../shared/types/desktop-api.js';
import {
  INITIAL_TRANSCRIPTION_SNAPSHOT,
  type DesktopTranscriptionSnapshot,
  type TranscriptSegmentView,
} from '../../../../shared/types/transcription-types.js';
import { randomUUID } from '../../../lib/random-uuid.js';
import { MicrophoneCapture } from '../audio/microphone-capture.js';
import { drainPendingSends } from './drain-pending-sends.js';

export interface UseDesktopTranscriptionOptions {
  readonly api: DesktopAPI | null;
  readonly authenticated: boolean;
  readonly realtimeSnapshot: RealtimeClientSnapshot;
  readonly audioSource: DesktopAudioSourceSnapshot;
  /**
   * Optional M32 input-language preference (`auto` or a concrete tag).
   * Mapped to provider languageHint only when a concrete language is selected.
   */
  readonly getInputLanguagePreference?: () => string;
}

/** Keep accepting transcript events briefly after stop so finals are not dropped. */
const STOPPING_ACCEPT_MS = 3_500;

/** Collapse provider revisions that restate/extend the previous finalized turn. */
export function shouldMergeTranscriptSegments(previous: string, next: string): boolean {
  const a = previous.trim().toLowerCase().replace(/\s+/g, ' ');
  const b = next.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!a || !b || a === b) {
    return Boolean(a && b);
  }
  return a.startsWith(b) || b.startsWith(a);
}

function debugTranscription(event: string, details: Record<string, number | string | null>): void {
  if (!import.meta.env.DEV) {
    return;
  }
  // Development-only lifecycle counters (never includes audio/transcript content).
  // eslint-disable-next-line no-console -- intentional bounded desktop diagnostics
  console.info(`[desktop-transcription] ${event}`, details);
}

function latencyNowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

async function acquireSystemAudioStream(): Promise<MediaStream> {
  const stream = await navigator.mediaDevices.getDisplayMedia({
    video: true,
    audio: true,
  });
  for (const track of stream.getVideoTracks()) {
    track.stop();
    stream.removeTrack(track);
  }
  return stream;
}

export function useDesktopTranscription({
  api,
  authenticated,
  realtimeSnapshot,
  audioSource,
  getInputLanguagePreference,
}: UseDesktopTranscriptionOptions) {
  const getInputLanguagePreferenceRef = useRef(getInputLanguagePreference);
  getInputLanguagePreferenceRef.current = getInputLanguagePreference;
  const [snapshot, setSnapshot] = useState<DesktopTranscriptionSnapshot>(
    INITIAL_TRANSCRIPTION_SNAPSHOT,
  );
  const captureRef = useRef<MicrophoneCapture | null>(null);
  const streamIdRef = useRef<string | null>(null);
  const acceptingStreamIdRef = useRef<string | null>(null);
  const acceptingUntilRef = useRef(0);
  const generationRef = useRef(0);
  const segmentsRef = useRef<TranscriptSegmentView[]>([]);
  const partialRef = useRef<{ segmentId: string; text: string; revision: number } | null>(null);
  const chunksSentRef = useRef(0);
  const bytesSentRef = useRef(0);
  const chunksRejectedRef = useRef(0);
  const pendingSendsRef = useRef<Promise<unknown>[]>([]);
  const stopInFlightRef = useRef(false);
  const listenStartedAtRef = useRef<number | null>(null);
  const firstChunkAtRef = useRef<number | null>(null);
  const firstPartialAtRef = useRef<number | null>(null);
  const firstFinalAtRef = useRef<number | null>(null);

  const publish = useCallback((patch: Partial<DesktopTranscriptionSnapshot>) => {
    setSnapshot((prev) => ({
      ...prev,
      ...patch,
      segments: patch.segments ?? segmentsRef.current,
      partialText:
        patch.partialText !== undefined ? patch.partialText : (partialRef.current?.text ?? null),
    }));
  }, []);

  const isAcceptingStream = useCallback((streamId: string | undefined | null): boolean => {
    if (!streamId) {
      return false;
    }
    if (streamIdRef.current === streamId) {
      return true;
    }
    return acceptingStreamIdRef.current === streamId && Date.now() <= acceptingUntilRef.current;
  }, []);

  const beginAcceptingStoppedStream = useCallback((streamId: string | null) => {
    if (!streamId) {
      return;
    }
    acceptingStreamIdRef.current = streamId;
    acceptingUntilRef.current = Date.now() + STOPPING_ACCEPT_MS;
  }, []);

  const resetTranscriptState = useCallback(() => {
    segmentsRef.current = [];
    partialRef.current = null;
    publish({
      segments: [],
      partialText: null,
    });
  }, [publish]);

  const stopCaptureAndStream = useCallback(
    async (options?: { notifyServer?: boolean }) => {
      if (!api) {
        return;
      }
      if (stopInFlightRef.current) {
        return;
      }
      stopInFlightRef.current = true;
      try {
        const streamId = streamIdRef.current;
        beginAcceptingStoppedStream(streamId);

        // Flush trailing PCM while the stream ID is still active so chunks are sent.
        await captureRef.current?.stop();
        const pending = pendingSendsRef.current;
        pendingSendsRef.current = [];
        await drainPendingSends(pending);

        generationRef.current += 1;
        streamIdRef.current = null;
        captureRef.current?.dispose();
        captureRef.current = null;
        await api.transcription.setMicrophoneAllowed(false);
        await api.audioSources.setLoopbackCaptureAllowed(false);

        if (options?.notifyServer !== false && streamId) {
          await api.transcription.stop({
            streamId,
            requestId: randomUUID(),
          });
        }

        debugTranscription('stop', {
          chunksSent: chunksSentRef.current,
          bytesSent: bytesSentRef.current,
          chunksRejected: chunksRejectedRef.current,
        });

        publish({
          capturePhase: 'idle',
          streamPhase: 'stopped',
          streamId: null,
          recording: false,
          errorCode: null,
          errorMessage: null,
        });
      } finally {
        stopInFlightRef.current = false;
      }
    },
    [api, beginAcceptingStoppedStream, publish],
  );

  useEffect(() => {
    if (!api) {
      return;
    }
    const unsubscribe = api.transcription.onProtocolMessage((message) => {
      const payloadStreamId =
        'payload' in message && message.payload && typeof message.payload === 'object'
          ? (message.payload as { streamId?: string }).streamId
          : undefined;

      if (payloadStreamId && !isAcceptingStream(payloadStreamId)) {
        return;
      }
      if (!payloadStreamId && !streamIdRef.current && !acceptingStreamIdRef.current) {
        return;
      }

      if (message.type === 'transcription.ready') {
        const generation = generationRef.current;
        chunksSentRef.current = 0;
        bytesSentRef.current = 0;
        chunksRejectedRef.current = 0;
        listenStartedAtRef.current = latencyNowMs();
        firstChunkAtRef.current = null;
        firstPartialAtRef.current = null;
        firstFinalAtRef.current = null;
        debugTranscription('latency', {
          stage: 'stream_ready',
          correlation: message.payload.streamId,
        });
        publish({
          streamPhase: 'ready',
          streamId: message.payload.streamId,
          errorCode: null,
          errorMessage: null,
        });
        void (async () => {
          const useLoopback = audioSource.kind === 'system';
          if (useLoopback) {
            await api.audioSources.setLoopbackCaptureAllowed(true);
          }
          await api.transcription.setMicrophoneAllowed(true);
          if (generation !== generationRef.current) {
            return;
          }
          if (audioSource.kind === 'application') {
            publish({
              streamPhase: 'error',
              capturePhase: 'device-unavailable',
              recording: false,
              errorCode: 'MICROPHONE_UNAVAILABLE',
              errorMessage:
                'Specific-application audio is not available in this build. Choose microphone or system audio in Settings.',
            });
            void stopCaptureAndStream({ notifyServer: true });
            return;
          }
          const capture = new MicrophoneCapture({
            deviceId: audioSource.microphoneDeviceId,
            acquireStream: useLoopback ? acquireSystemAudioStream : undefined,
          });
          captureRef.current = capture;
          capture.subscribe((event) => {
            if (generation !== generationRef.current) {
              return;
            }
            if (event.type === 'phase') {
              if (event.phase === 'recording' && listenStartedAtRef.current !== null) {
                debugTranscription('latency', {
                  stage: 'capture_active',
                  msSinceReady: Math.round(latencyNowMs() - listenStartedAtRef.current),
                });
              }
              publish({
                capturePhase: event.phase,
                recording: event.phase === 'recording',
              });
              return;
            }
            if (event.type === 'diagnostics') {
              if (event.framesEmitted === 1 || event.framesEmitted % 50 === 0) {
                debugTranscription('capture', {
                  captureSampleRateHz: event.captureSampleRateHz,
                  outputSampleRateHz: event.outputSampleRateHz,
                  framesEmitted: event.framesEmitted,
                  bytesEmitted: event.bytesEmitted,
                });
              }
              return;
            }
            if (event.type === 'error') {
              publish({
                capturePhase: event.phase,
                recording: false,
                errorCode:
                  event.phase === 'permission-denied'
                    ? 'MICROPHONE_PERMISSION_DENIED'
                    : event.phase === 'device-unavailable'
                      ? 'MICROPHONE_UNAVAILABLE'
                      : 'CAPTURE_FAILED',
                errorMessage: event.message,
                streamPhase: 'error',
              });
              void stopCaptureAndStream({ notifyServer: true });
              return;
            }
            if (event.type === 'chunk' && streamIdRef.current) {
              if (firstChunkAtRef.current === null && listenStartedAtRef.current !== null) {
                firstChunkAtRef.current = latencyNowMs();
                debugTranscription('latency', {
                  stage: 'first_audio_chunk',
                  msSinceReady: Math.round(firstChunkAtRef.current - listenStartedAtRef.current),
                });
              }
              const audioBytes = new Uint8Array(event.pcm16le);
              const sendPromise = api.transcription
                .sendAudioChunk({
                  streamId: streamIdRef.current,
                  sequence: event.sequence,
                  audioBase64: bytesToBase64(audioBytes),
                })
                .then((result) => {
                  if (result.ok) {
                    chunksSentRef.current += 1;
                    bytesSentRef.current += audioBytes.byteLength;
                    if (chunksSentRef.current === 1 && listenStartedAtRef.current !== null) {
                      debugTranscription('latency', {
                        stage: 'first_chunk_acked',
                        msSinceReady: Math.round(latencyNowMs() - listenStartedAtRef.current),
                      });
                    }
                  } else {
                    chunksRejectedRef.current += 1;
                    if (chunksRejectedRef.current <= 3) {
                      debugTranscription('chunk-rejected', {
                        category: 'transport',
                        sequence: event.sequence,
                      });
                    }
                  }
                })
                .catch(() => {
                  chunksRejectedRef.current += 1;
                });
              pendingSendsRef.current.push(sendPromise);
            }
          });
          await capture.start();
        })();
        return;
      }

      if (message.type === 'transcript.partial') {
        if (firstPartialAtRef.current === null && listenStartedAtRef.current !== null) {
          firstPartialAtRef.current = latencyNowMs();
          debugTranscription('latency', {
            stage: 'first_partial',
            msSinceReady: Math.round(firstPartialAtRef.current - listenStartedAtRef.current),
          });
        }
        partialRef.current = {
          segmentId: message.payload.segmentId,
          text: message.payload.text,
          revision: message.payload.revision,
        };
        publish({ partialText: message.payload.text });
        return;
      }

      if (message.type === 'transcript.final') {
        if (firstFinalAtRef.current === null && listenStartedAtRef.current !== null) {
          firstFinalAtRef.current = latencyNowMs();
          debugTranscription('latency', {
            stage: 'first_final',
            msSinceReady: Math.round(firstFinalAtRef.current - listenStartedAtRef.current),
          });
        }
        const next: TranscriptSegmentView = {
          segmentId: message.payload.segmentId,
          text: message.payload.text,
          revision: message.payload.revision,
          isFinal: true,
          language: message.payload.language,
        };
        const without = segmentsRef.current.filter((seg) => seg.segmentId !== next.segmentId);
        const last = without[without.length - 1];
        // Provider mid-phrase commits can emit a new segmentId whose text extends
        // (or is extended by) the previous final. Collapse those revisions so the
        // UI does not show duplicated fragments.
        if (last && shouldMergeTranscriptSegments(last.text, next.text)) {
          without[without.length - 1] = {
            ...next,
            segmentId: last.segmentId,
            language: next.language ?? last.language,
          };
          segmentsRef.current = without.slice(-TRANSCRIPTION_MAX_VISIBLE_SEGMENTS);
        } else {
          segmentsRef.current = [...without, next].slice(-TRANSCRIPTION_MAX_VISIBLE_SEGMENTS);
        }
        if (
          partialRef.current?.segmentId === next.segmentId ||
          (last && partialRef.current?.segmentId === last.segmentId)
        ) {
          partialRef.current = null;
        }
        publish({
          segments: segmentsRef.current,
          partialText: partialRef.current?.text ?? null,
        });
        return;
      }

      if (message.type === 'transcription.stopped') {
        beginAcceptingStoppedStream(message.payload.streamId);
        void stopCaptureAndStream({ notifyServer: false });
        publish({
          streamPhase: 'stopped',
          recording: false,
          capturePhase: 'idle',
          streamId: null,
        });
        return;
      }

      if (message.type === 'transcription.error') {
        // Incomplete/empty finalization is a normal stop outcome, not a credentials failure.
        if (message.payload.code === 'TRANSCRIPTION_INCOMPLETE') {
          void stopCaptureAndStream({ notifyServer: false });
          publish({
            streamPhase: 'stopped',
            recording: false,
            capturePhase: 'idle',
            streamId: null,
            errorCode: null,
            errorMessage: null,
          });
          return;
        }
        publish({
          streamPhase: 'error',
          recording: false,
          errorCode: message.payload.code,
          errorMessage: message.payload.message,
        });
        void stopCaptureAndStream({ notifyServer: false });
      }
    });
    return unsubscribe;
  }, [
    api,
    audioSource.kind,
    audioSource.microphoneDeviceId,
    beginAcceptingStoppedStream,
    isAcceptingStream,
    publish,
    stopCaptureAndStream,
  ]);

  useEffect(() => {
    if (!authenticated) {
      void stopCaptureAndStream({ notifyServer: false });
      resetTranscriptState();
      publish({
        ...INITIAL_TRANSCRIPTION_SNAPSHOT,
      });
    }
  }, [authenticated, publish, resetTranscriptState, stopCaptureAndStream]);

  useEffect(() => {
    if (
      authenticated &&
      streamIdRef.current &&
      realtimeSnapshot.phase !== 'connected' &&
      realtimeSnapshot.phase !== 'connecting' &&
      realtimeSnapshot.phase !== 'reconnecting'
    ) {
      void stopCaptureAndStream({ notifyServer: false });
      publish({
        streamPhase: 'error',
        recording: false,
        errorCode: 'TRANSCRIPTION_PROVIDER_UNAVAILABLE',
        errorMessage: 'Realtime connection lost. Microphone capture stopped.',
      });
    }
  }, [authenticated, publish, realtimeSnapshot.phase, stopCaptureAndStream]);

  useEffect(() => {
    return () => {
      void stopCaptureAndStream({ notifyServer: true });
      captureRef.current?.dispose();
    };
  }, [stopCaptureAndStream]);

  const startListening = useCallback(async () => {
    if (!api || !authenticated) {
      return;
    }
    if (realtimeSnapshot.phase !== 'connected') {
      publish({
        streamPhase: 'error',
        errorCode: 'TRANSCRIPTION_NOT_READY',
        errorMessage: 'Connect to realtime before starting the microphone.',
      });
      return;
    }
    if (
      snapshot.recording ||
      snapshot.streamPhase === 'starting' ||
      snapshot.streamPhase === 'ready'
    ) {
      return;
    }

    generationRef.current += 1;
    const streamId = randomUUID();
    streamIdRef.current = streamId;
    acceptingStreamIdRef.current = streamId;
    acceptingUntilRef.current = Number.POSITIVE_INFINITY;
    publish({
      streamPhase: 'starting',
      streamId,
      capturePhase: 'starting',
      recording: false,
      errorCode: null,
      errorMessage: null,
    });

    const languageHint = toTranscriptionLanguageHint(
      getInputLanguagePreferenceRef.current?.() ?? 'auto',
    );
    const result = await api.transcription.start({
      streamId,
      ...(languageHint ? { languageHint } : {}),
    });
    if (!result.ok) {
      streamIdRef.current = null;
      acceptingStreamIdRef.current = null;
      publish({
        streamPhase: 'error',
        streamId: null,
        capturePhase: 'idle',
        errorCode: 'TRANSCRIPTION_PROVIDER_UNAVAILABLE',
        errorMessage: result.message ?? 'Unable to start transcription.',
      });
    }
  }, [
    api,
    authenticated,
    publish,
    realtimeSnapshot.phase,
    snapshot.recording,
    snapshot.streamPhase,
  ]);

  const stopListening = useCallback(async () => {
    await stopCaptureAndStream({ notifyServer: true });
  }, [stopCaptureAndStream]);

  const clearTranscript = useCallback(() => {
    resetTranscriptState();
  }, [resetTranscriptState]);

  const statusLabel = useMemo(() => {
    if (snapshot.recording) {
      return 'Recording';
    }
    if (snapshot.streamPhase === 'starting' || snapshot.streamPhase === 'ready') {
      return 'Starting';
    }
    if (realtimeSnapshot.phase === 'reconnecting') {
      return 'Reconnecting';
    }
    if (snapshot.streamPhase === 'error' || snapshot.capturePhase === 'error') {
      return 'Error';
    }
    if (snapshot.streamPhase === 'stopped') {
      return 'Stopped';
    }
    return 'Idle';
  }, [realtimeSnapshot.phase, snapshot.capturePhase, snapshot.recording, snapshot.streamPhase]);

  return {
    snapshot,
    statusLabel,
    startListening,
    stopListening,
    clearTranscript,
  };
}
