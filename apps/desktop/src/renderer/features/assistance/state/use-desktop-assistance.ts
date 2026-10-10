import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { RealtimeClientSnapshot } from '@project/realtime/browser';

import type { DesktopAPI } from '../../../../shared/types/desktop-api.js';
import {
  INITIAL_ASSISTANCE_SNAPSHOT,
  type DesktopAssistanceSnapshot,
} from '../../../../shared/types/assistance-types.js';
import type { DesktopTranscriptionSnapshot } from '../../../../shared/types/transcription-types.js';
import { randomUUID } from '../../../lib/random-uuid.js';

export interface UseDesktopAssistanceOptions {
  readonly api: DesktopAPI | null;
  readonly authenticated: boolean;
  readonly realtimeSnapshot: RealtimeClientSnapshot;
  readonly transcriptionSnapshot: DesktopTranscriptionSnapshot;
}

export function useDesktopAssistance({
  api,
  authenticated,
  realtimeSnapshot,
  transcriptionSnapshot,
}: UseDesktopAssistanceOptions) {
  const [snapshot, setSnapshot] = useState<DesktopAssistanceSnapshot>(INITIAL_ASSISTANCE_SNAPSHOT);
  const [showDisclosure, setShowDisclosure] = useState(false);
  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;
  const transcriptionRef = useRef(transcriptionSnapshot);
  transcriptionRef.current = transcriptionSnapshot;
  const generationRef = useRef(0);

  const publish = useCallback((patch: Partial<DesktopAssistanceSnapshot>) => {
    setSnapshot((current) => {
      const next = { ...current, ...patch };
      snapshotRef.current = next;
      return next;
    });
  }, []);

  const reset = useCallback(() => {
    generationRef.current += 1;
    setShowDisclosure(false);
    setSnapshot(INITIAL_ASSISTANCE_SNAPSHOT);
    snapshotRef.current = INITIAL_ASSISTANCE_SNAPSHOT;
  }, []);

  useEffect(() => {
    if (!api) {
      return;
    }
    return api.assistance.onProtocolMessage((message) => {
      if (message.type === 'assistance.status') {
        publish({
          phase: message.payload.phase,
          pendingRequestId:
            message.payload.phase === 'evaluating' || message.payload.phase === 'generating'
              ? (message.payload.requestId ?? snapshotRef.current.pendingRequestId)
              : message.payload.phase === 'idle'
                ? null
                : snapshotRef.current.pendingRequestId,
          errorCode: message.payload.phase === 'error' ? snapshotRef.current.errorCode : null,
          errorMessage: message.payload.phase === 'error' ? snapshotRef.current.errorMessage : null,
        });
        return;
      }
      if (message.type === 'assistance.suggestion') {
        const pending = snapshotRef.current.pendingRequestId;
        // Reject only when a different in-flight request is tracked. Automatic
        // results set pending via assistance.status (evaluating/generating).
        if (pending && message.payload.requestId !== pending) {
          return;
        }
        publish({
          phase: 'completed',
          pendingRequestId: null,
          errorCode: null,
          errorMessage: null,
          suggestion: {
            suggestionId: message.payload.suggestionId,
            requestId: message.payload.requestId,
            suggestedReply: message.payload.suggestedReply,
            responseLanguage: message.payload.responseLanguage,
            triggerType: message.payload.triggerType,
            requiresPersonalization: message.payload.requiresPersonalization,
            automatic: message.payload.automatic,
            sourceSegmentIds: message.payload.sourceSegmentIds,
            questionId: message.payload.questionId,
            sourceQuestionText: message.payload.sourceQuestionText,
          },
        });
        return;
      }
      if (message.type === 'assistance.skipped') {
        publish({
          phase: 'skipped',
          pendingRequestId: null,
          errorCode: null,
          errorMessage: null,
        });
        return;
      }
      if (message.type === 'assistance.error') {
        // Missing stream is expected before listening / during startup races.
        // Never treat it as a fatal shell error unless the user explicitly requested help.
        if (
          message.payload.code === 'ASSISTANCE_STREAM_NOT_FOUND' &&
          !snapshotRef.current.pendingRequestId
        ) {
          return;
        }
        const errorMessage =
          message.payload.code === 'ASSISTANCE_STREAM_NOT_FOUND'
            ? 'Start listening and let the app capture a question before requesting an answer.'
            : message.payload.message;
        publish({
          phase: 'error',
          pendingRequestId: null,
          errorCode: message.payload.code,
          errorMessage,
        });
      }
    });
  }, [api, publish]);

  useEffect(() => {
    if (!authenticated) {
      reset();
    }
  }, [authenticated, reset]);

  useEffect(() => {
    if (transcriptionSnapshot.streamPhase === 'stopped' || !transcriptionSnapshot.streamId) {
      if (
        snapshotRef.current.phase === 'evaluating' ||
        snapshotRef.current.phase === 'generating'
      ) {
        publish({
          phase: 'idle',
          pendingRequestId: null,
        });
      }
      // Idle without a stream is normal — clear stale stream-lifecycle assistance errors.
      if (snapshotRef.current.errorCode === 'ASSISTANCE_STREAM_NOT_FOUND') {
        publish({
          phase: 'idle',
          pendingRequestId: null,
          errorCode: null,
          errorMessage: null,
        });
      }
    }
  }, [publish, transcriptionSnapshot.streamId, transcriptionSnapshot.streamPhase]);

  const syncConfigure = useCallback(
    async (next: DesktopAssistanceSnapshot) => {
      // Preferences may change in the UI at any time; server sync requires a
      // server-acknowledged stream (transcription.ready), not merely a local start ID.
      if (
        !api ||
        !transcriptionSnapshot.streamId ||
        transcriptionSnapshot.streamPhase !== 'ready'
      ) {
        return { ok: false as const, message: 'Start listening before configuring assistance.' };
      }
      if (realtimeSnapshot.phase !== 'connected') {
        return { ok: false as const, message: 'Realtime connection is not ready.' };
      }
      return api.assistance.configure({
        streamId: transcriptionSnapshot.streamId,
        automaticEnabled: next.automaticEnabled,
        conversationMode: next.conversationMode,
        responseStyle: next.responseStyle,
        outputLanguage: next.outputLanguage,
        disclosureAcknowledged: next.disclosureAcknowledged,
      });
    },
    [
      api,
      realtimeSnapshot.phase,
      transcriptionSnapshot.streamId,
      transcriptionSnapshot.streamPhase,
    ],
  );

  /**
   * Server assistance context is per-stream and resets on stop/start.
   * Re-apply the client's desired settings only after transcription.ready so
   * configure cannot race ahead of server stream registration.
   */
  useEffect(() => {
    if (!api || !authenticated) {
      return;
    }
    if (!transcriptionSnapshot.streamId) {
      return;
    }
    if (transcriptionSnapshot.streamPhase !== 'ready') {
      return;
    }
    if (realtimeSnapshot.phase !== 'connected') {
      return;
    }
    void syncConfigure(snapshotRef.current);
  }, [
    api,
    authenticated,
    realtimeSnapshot.phase,
    syncConfigure,
    transcriptionSnapshot.streamId,
    transcriptionSnapshot.streamPhase,
  ]);

  const setConversationMode = useCallback(
    async (conversationMode: DesktopAssistanceSnapshot['conversationMode']) => {
      const next = { ...snapshotRef.current, conversationMode };
      publish({ conversationMode });
      await syncConfigure(next);
    },
    [publish, syncConfigure],
  );

  const setResponseStyle = useCallback(
    async (responseStyle: DesktopAssistanceSnapshot['responseStyle']) => {
      const next = { ...snapshotRef.current, responseStyle };
      publish({ responseStyle });
      await syncConfigure(next);
    },
    [publish, syncConfigure],
  );

  const setOutputLanguage = useCallback(
    async (outputLanguage: string) => {
      const next = { ...snapshotRef.current, outputLanguage };
      publish({ outputLanguage });
      await syncConfigure(next);
    },
    [publish, syncConfigure],
  );

  const requestEnableAutomatic = useCallback(() => {
    if (!snapshotRef.current.disclosureAcknowledged) {
      setShowDisclosure(true);
      return;
    }
    void (async () => {
      const next = { ...snapshotRef.current, automaticEnabled: true };
      publish({ automaticEnabled: true });
      await syncConfigure(next);
    })();
  }, [publish, syncConfigure]);

  const acknowledgeDisclosureAndEnable = useCallback(async () => {
    setShowDisclosure(false);
    const next = {
      ...snapshotRef.current,
      automaticEnabled: true,
      disclosureAcknowledged: true,
    };
    publish({ automaticEnabled: true, disclosureAcknowledged: true });
    await syncConfigure(next);
  }, [publish, syncConfigure]);

  const disableAutomatic = useCallback(async () => {
    const next = { ...snapshotRef.current, automaticEnabled: false };
    publish({ automaticEnabled: false });
    await syncConfigure(next);
  }, [publish, syncConfigure]);

  const suggestResponse = useCallback(async () => {
    if (!api || !transcriptionSnapshot.streamId || transcriptionSnapshot.streamPhase !== 'ready') {
      publish({
        phase: 'error',
        errorCode: 'ASSISTANCE_STREAM_NOT_FOUND',
        errorMessage:
          'Start listening and let the app capture a question before requesting an answer.',
      });
      return;
    }
    if (transcriptionSnapshot.segments.length === 0) {
      publish({
        phase: 'error',
        errorCode: 'ASSISTANCE_INSUFFICIENT_CONTEXT',
        errorMessage: 'Not enough finalized conversation context for a suggestion.',
      });
      return;
    }
    if (snapshotRef.current.pendingRequestId) {
      return;
    }
    const requestId = randomUUID();
    generationRef.current += 1;
    publish({
      pendingRequestId: requestId,
      phase: 'generating',
      errorCode: null,
      errorMessage: null,
    });
    await syncConfigure(snapshotRef.current);
    // Stream may have stopped while settings synced.
    if (
      transcriptionRef.current.streamId !== transcriptionSnapshot.streamId ||
      transcriptionRef.current.streamPhase !== 'ready'
    ) {
      publish({
        phase: 'error',
        pendingRequestId: null,
        errorCode: 'ASSISTANCE_STREAM_NOT_FOUND',
        errorMessage:
          'Start listening and let the app capture a question before requesting an answer.',
      });
      return;
    }
    const result = await api.assistance.request({
      streamId: transcriptionSnapshot.streamId,
      requestId,
    });
    if (!result.ok) {
      publish({
        phase: 'error',
        pendingRequestId: null,
        errorCode: 'ASSISTANCE_INTERNAL_ERROR',
        errorMessage: result.message ?? 'Unable to request a suggestion.',
      });
    }
  }, [
    api,
    publish,
    syncConfigure,
    transcriptionSnapshot.segments.length,
    transcriptionSnapshot.streamId,
    transcriptionSnapshot.streamPhase,
  ]);

  const copySuggestion = useCallback(async () => {
    const text = snapshotRef.current.suggestion?.suggestedReply;
    if (!api || !text) {
      return { ok: false as const };
    }
    return api.assistance.copyText(text);
  }, [api]);

  const dismissSuggestion = useCallback(() => {
    publish({
      suggestion: null,
      phase: 'idle',
      errorCode: null,
      errorMessage: null,
    });
  }, [publish]);

  const statusLabel = useMemo(() => {
    switch (snapshot.phase) {
      case 'evaluating':
        return 'Evaluating';
      case 'generating':
        return 'Generating';
      case 'completed':
        return 'Suggestion ready';
      case 'skipped':
        return 'No suggestion needed';
      case 'error':
        return 'Assistance error';
      default:
        return 'Idle';
    }
  }, [snapshot.phase]);

  return {
    snapshot,
    statusLabel,
    showDisclosure,
    setConversationMode,
    setResponseStyle,
    setOutputLanguage,
    requestEnableAutomatic,
    acknowledgeDisclosureAndEnable,
    cancelDisclosure: () => setShowDisclosure(false),
    disableAutomatic,
    suggestResponse,
    copySuggestion,
    dismissSuggestion,
    reset,
  };
}
