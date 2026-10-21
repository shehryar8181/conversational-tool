import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  CLIENT_CLARIFY_REQUIREMENTS_INSTRUCTION,
  CLIENT_FOLLOW_UP_DRAFT_INSTRUCTION,
  MEETING_ACTION_ITEMS_INSTRUCTION,
  MEETING_SUMMARY_INSTRUCTION,
  type RealtimeClientSnapshot,
} from '@project/realtime/browser';

import type { DesktopAPI } from '../../../../shared/types/desktop-api.js';
import {
  INITIAL_ASSISTANCE_SNAPSHOT,
  MAX_ASSISTANCE_ANSWER_HISTORY,
  type DesktopAssistanceSnapshot,
  type DesktopAssistanceSuggestion,
} from '../../../../shared/types/assistance-types.js';
import type { DesktopTranscriptionSnapshot } from '../../../../shared/types/transcription-types.js';
import { randomUUID } from '../../../lib/random-uuid.js';
import {
  loadAssistancePreferences,
  saveAssistancePreferences,
} from '../lib/assistance-preferences.js';
import { spokenAnswerMismatchesVisibleQuestion } from '../lib/suggestion-matches-transcript.js';

export interface AssistanceHistoryPersistInput {
  readonly requestId: string;
  readonly turnId?: string;
  readonly questionText: string;
  readonly answerText: string;
  readonly conversationMode: string;
  readonly requestKind: 'assistance' | 'vision' | 'screen_coding' | 'screen_debugging';
  readonly triggerType?: string | null;
  readonly automatic: boolean;
}

export interface UseDesktopAssistanceOptions {
  readonly api: DesktopAPI | null;
  readonly authenticated: boolean;
  readonly realtimeSnapshot: RealtimeClientSnapshot;
  readonly transcriptionSnapshot: DesktopTranscriptionSnapshot;
  /**
   * Optional M30 conversation-session generation. When provided, protocol updates
   * captured under an older generation after a session reset are discarded.
   */
  readonly getConversationSessionGeneration?: () => number;
  /** Optional M31 persistence hook for finalized answers (fire-and-forget). */
  readonly onPersistHistoryTurn?: (input: AssistanceHistoryPersistInput) => void;
}

function createSnapshotFromPrefs(): DesktopAssistanceSnapshot {
  const prefs = loadAssistancePreferences();
  return {
    ...INITIAL_ASSISTANCE_SNAPSHOT,
    automaticEnabled: prefs.automaticEnabled,
    disclosureAcknowledged: prefs.disclosureAcknowledged,
    conversationMode: prefs.conversationMode,
    responseStyle: prefs.responseStyle,
    outputLanguage: prefs.outputLanguage,
    inputLanguage: prefs.inputLanguage,
    suggestion: null,
    answerHistory: [],
    phase: 'idle',
    errorCode: null,
    errorMessage: null,
    pendingRequestId: null,
  };
}

const MAX_SUPERSEDED_ASSISTANCE_REQUEST_IDS = 48;

/**
 * Drop protocol traffic for superseded generations.
 * While a request is pending, only that requestId is accepted.
 * RequestIds explicitly marked superseded (replaced by a newer generation) are
 * always rejected — including late completions after the newer answer finished.
 * A different non-superseded requestId with no pending in-flight request is
 * accepted so a new answer is not stuck behind the previous completed suggestion
 * when a status frame was missed.
 */
export function isStaleAssistanceRequest(
  snapshot: DesktopAssistanceSnapshot,
  requestId: string,
  supersededRequestIds?: ReadonlySet<string>,
): boolean {
  if (supersededRequestIds?.has(requestId)) {
    return true;
  }
  const pending = snapshot.pendingRequestId;
  if (pending) {
    return requestId !== pending;
  }
  return false;
}

function rememberSupersededRequestId(
  store: Set<string>,
  requestId: string | null | undefined,
): void {
  if (!requestId) {
    return;
  }
  store.add(requestId);
  while (store.size > MAX_SUPERSEDED_ASSISTANCE_REQUEST_IDS) {
    const oldest = store.values().next().value;
    if (oldest === undefined) {
      break;
    }
    store.delete(oldest);
  }
}

/** Mark every previously observed requestId except `keep` as superseded. */
function supersedeSeenExcept(
  superseded: Set<string>,
  seen: ReadonlySet<string>,
  keep: string,
): void {
  for (const requestId of seen) {
    if (requestId !== keep) {
      rememberSupersededRequestId(superseded, requestId);
    }
  }
}

function persistPreferences(snapshot: DesktopAssistanceSnapshot): void {
  saveAssistancePreferences({
    automaticEnabled: snapshot.automaticEnabled,
    disclosureAcknowledged: snapshot.disclosureAcknowledged,
    conversationMode: snapshot.conversationMode,
    responseStyle: snapshot.responseStyle,
    outputLanguage: snapshot.outputLanguage,
    inputLanguage: snapshot.inputLanguage,
  });
}

/** Server rejects automaticEnabled without disclosure — send the effective value. */
function toConfigurePayload(
  snapshot: DesktopAssistanceSnapshot,
  options?: { clearScreenContext?: boolean },
) {
  const disclosed = snapshot.disclosureAcknowledged;
  const payload: {
    automaticEnabled: boolean;
    conversationMode: DesktopAssistanceSnapshot['conversationMode'];
    responseStyle: DesktopAssistanceSnapshot['responseStyle'];
    outputLanguage: string;
    disclosureAcknowledged: boolean;
    screenContextSummary?: string;
  } = {
    automaticEnabled: snapshot.automaticEnabled && disclosed,
    conversationMode: snapshot.conversationMode,
    responseStyle: snapshot.responseStyle,
    outputLanguage: snapshot.outputLanguage,
    disclosureAcknowledged: disclosed,
  };
  // Omit screen context on ordinary configures so text answer generation does not
  // depend on vision state, and so we do not clear server context accidentally.
  if (options?.clearScreenContext) {
    payload.screenContextSummary = '';
  } else if (snapshot.screenContextSummary != null) {
    payload.screenContextSummary = snapshot.screenContextSummary;
  }
  return payload;
}

export function useDesktopAssistance({
  api,
  authenticated,
  realtimeSnapshot,
  transcriptionSnapshot,
  getConversationSessionGeneration,
  onPersistHistoryTurn,
}: UseDesktopAssistanceOptions) {
  const onPersistHistoryTurnRef = useRef(onPersistHistoryTurn);
  onPersistHistoryTurnRef.current = onPersistHistoryTurn;
  const [snapshot, setSnapshot] = useState<DesktopAssistanceSnapshot>(() =>
    createSnapshotFromPrefs(),
  );
  const [showDisclosure, setShowDisclosure] = useState(false);
  // Intentionally not re-synced from `snapshot` each render — protocol handlers
  // rely on publish()/reset() keeping this ref current within the same turn.
  const snapshotRef = useRef(snapshot);
  const transcriptionRef = useRef(transcriptionSnapshot);
  transcriptionRef.current = transcriptionSnapshot;
  const generationRef = useRef(0);
  /** Bumped on conversation-session reset so late protocol/vision results cannot apply. */
  const contextEpochRef = useRef(0);
  const boundSessionGenerationRef = useRef(
    getConversationSessionGeneration ? getConversationSessionGeneration() : 0,
  );
  const getSessionGenerationRef = useRef(getConversationSessionGeneration);
  getSessionGenerationRef.current = getConversationSessionGeneration;
  const requestStartedAtRef = useRef<Map<string, number>>(new Map());
  const firstDeltaLoggedRef = useRef<Set<string>>(new Set());
  /** RequestIds replaced by a newer generation — late traffic must not repaint them. */
  const supersededRequestIdsRef = useRef<Set<string>>(new Set());
  /** All assistance requestIds observed in this session (for supersession). */
  const seenRequestIdsRef = useRef<Set<string>>(new Set());

  const noteAssistanceRequestId = useCallback((requestId: string | null | undefined) => {
    if (!requestId) {
      return;
    }
    seenRequestIdsRef.current.add(requestId);
    while (seenRequestIdsRef.current.size > MAX_SUPERSEDED_ASSISTANCE_REQUEST_IDS) {
      const oldest = seenRequestIdsRef.current.values().next().value;
      if (oldest === undefined) {
        break;
      }
      seenRequestIdsRef.current.delete(oldest);
    }
  }, []);

  const isContextCurrent = useCallback(() => {
    const getGen = getSessionGenerationRef.current;
    if (getGen) {
      return getGen() === boundSessionGenerationRef.current;
    }
    return true;
  }, []);

  const publish = useCallback((patch: Partial<DesktopAssistanceSnapshot>) => {
    // Update the ref synchronously so protocol handlers in the same turn see
    // the latest pendingRequestId / suggestion (setState updaters may batch).
    const next = { ...snapshotRef.current, ...patch };
    snapshotRef.current = next;
    setSnapshot(next);
  }, []);

  const reset = useCallback(() => {
    generationRef.current += 1;
    supersededRequestIdsRef.current.clear();
    seenRequestIdsRef.current.clear();
    requestStartedAtRef.current.clear();
    firstDeltaLoggedRef.current.clear();
    setShowDisclosure(false);
    const next = createSnapshotFromPrefs();
    setSnapshot(next);
    snapshotRef.current = next;
  }, []);

  useEffect(() => {
    if (!api) {
      return;
    }
    return api.assistance.onProtocolMessage((message) => {
      const epoch = contextEpochRef.current;
      if (!isContextCurrent()) {
        return;
      }
      if (message.type === 'assistance.status') {
        noteAssistanceRequestId(message.payload.requestId);
        if (
          message.payload.requestId &&
          supersededRequestIdsRef.current.has(message.payload.requestId)
        ) {
          return;
        }
        const workingPhase =
          message.payload.phase === 'evaluating' ||
          message.payload.phase === 'generating' ||
          message.payload.phase === 'awaiting_continuation';
        const nextPending = workingPhase
          ? (message.payload.requestId ?? snapshotRef.current.pendingRequestId)
          : message.payload.phase === 'idle' ||
              message.payload.phase === 'completed' ||
              message.payload.phase === 'skipped' ||
              message.payload.phase === 'error'
            ? null
            : snapshotRef.current.pendingRequestId;
        const workingOnNewRequest =
          Boolean(message.payload.requestId) &&
          workingPhase &&
          message.payload.requestId !== snapshotRef.current.suggestion?.requestId &&
          message.payload.requestId !== snapshotRef.current.pendingRequestId;
        if (workingOnNewRequest && message.payload.requestId) {
          supersedeSeenExcept(
            supersededRequestIdsRef.current,
            seenRequestIdsRef.current,
            message.payload.requestId,
          );
          if (!requestStartedAtRef.current.has(message.payload.requestId)) {
            requestStartedAtRef.current.set(message.payload.requestId, performance.now());
            if (import.meta.env.DEV) {
              // eslint-disable-next-line no-console -- content-free latency diagnostics
              console.info('[desktop-assistance] latency', {
                stage: 'generation_started',
                requestId: message.payload.requestId,
                phase: message.payload.phase,
              });
            }
          }
        }
        if (contextEpochRef.current !== epoch || !isContextCurrent()) {
          return;
        }
        const clearPriorSuggestion =
          workingPhase &&
          Boolean(message.payload.requestId) &&
          message.payload.requestId !== snapshotRef.current.suggestion?.requestId;
        publish({
          phase: message.payload.phase,
          pendingRequestId: nextPending,
          errorCode: message.payload.phase === 'error' ? snapshotRef.current.errorCode : null,
          errorMessage: message.payload.phase === 'error' ? snapshotRef.current.errorMessage : null,
          // Clear the prior answer as soon as a new question is in flight so it
          // cannot be mistaken for the response to the new question.
          ...(clearPriorSuggestion ? { suggestion: null } : {}),
        });
        return;
      }
      if (message.type === 'assistance.suggestion_delta') {
        noteAssistanceRequestId(message.payload.requestId);
        if (
          isStaleAssistanceRequest(
            snapshotRef.current,
            message.payload.requestId,
            supersededRequestIdsRef.current,
          )
        ) {
          return;
        }
        if (contextEpochRef.current !== epoch || !isContextCurrent()) {
          return;
        }
        if (
          snapshotRef.current.suggestion?.requestId !== message.payload.requestId ||
          snapshotRef.current.pendingRequestId !== message.payload.requestId
        ) {
          supersedeSeenExcept(
            supersededRequestIdsRef.current,
            seenRequestIdsRef.current,
            message.payload.requestId,
          );
        }
        if (!firstDeltaLoggedRef.current.has(message.payload.requestId)) {
          firstDeltaLoggedRef.current.add(message.payload.requestId);
          const started = requestStartedAtRef.current.get(message.payload.requestId);
          if (import.meta.env.DEV) {
            // eslint-disable-next-line no-console -- content-free latency diagnostics
            console.info('[desktop-assistance] latency', {
              stage: 'first_answer_delta_rendered',
              requestId: message.payload.requestId,
              msSinceStart: started !== undefined ? Math.round(performance.now() - started) : null,
            });
          }
        }
        const prior =
          snapshotRef.current.suggestion?.requestId === message.payload.requestId
            ? snapshotRef.current.suggestion.suggestedReply
            : '';
        publish({
          phase: 'generating',
          pendingRequestId: message.payload.requestId,
          errorCode: null,
          errorMessage: null,
          suggestion: {
            suggestionId:
              snapshotRef.current.suggestion?.requestId === message.payload.requestId
                ? snapshotRef.current.suggestion.suggestionId
                : message.payload.requestId,
            requestId: message.payload.requestId,
            suggestedReply: `${prior}${message.payload.delta}`.slice(0, 2_000),
            triggerType: snapshotRef.current.suggestion?.triggerType ?? 'question',
            requiresPersonalization:
              snapshotRef.current.suggestion?.requiresPersonalization ?? false,
            automatic: snapshotRef.current.suggestion?.automatic ?? true,
            sourceSegmentIds: snapshotRef.current.suggestion?.sourceSegmentIds ?? [],
            streaming: true,
          },
        });
        return;
      }
      if (message.type === 'assistance.suggestion') {
        noteAssistanceRequestId(message.payload.requestId);
        if (
          isStaleAssistanceRequest(
            snapshotRef.current,
            message.payload.requestId,
            supersededRequestIdsRef.current,
          )
        ) {
          return;
        }
        if (contextEpochRef.current !== epoch || !isContextCurrent()) {
          return;
        }
        supersedeSeenExcept(
          supersededRequestIdsRef.current,
          seenRequestIdsRef.current,
          message.payload.requestId,
        );
        const started = requestStartedAtRef.current.get(message.payload.requestId);
        if (import.meta.env.DEV) {
          // eslint-disable-next-line no-console -- content-free latency diagnostics
          console.info('[desktop-assistance] latency', {
            stage: 'answer_completed_rendered',
            requestId: message.payload.requestId,
            msSinceStart: started !== undefined ? Math.round(performance.now() - started) : null,
          });
        }
        requestStartedAtRef.current.delete(message.payload.requestId);
        firstDeltaLoggedRef.current.delete(message.payload.requestId);
        const completed: DesktopAssistanceSuggestion = {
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
          streaming: false,
        };
        const priorHistory = snapshotRef.current.answerHistory.filter(
          (item) => item.suggestionId !== completed.suggestionId,
        );
        const answerHistory = [...priorHistory, completed].slice(-MAX_ASSISTANCE_ANSWER_HISTORY);
        publish({
          phase: 'completed',
          pendingRequestId: null,
          errorCode: null,
          errorMessage: null,
          suggestion: completed,
          answerHistory,
        });
        const questionText = completed.sourceQuestionText?.trim();
        if (questionText && completed.suggestedReply.trim()) {
          onPersistHistoryTurnRef.current?.({
            requestId: completed.requestId,
            turnId: completed.suggestionId,
            questionText,
            answerText: completed.suggestedReply,
            conversationMode: snapshotRef.current.conversationMode,
            requestKind: 'assistance',
            triggerType: completed.triggerType,
            automatic: completed.automatic,
          });
        }
        return;
      }
      if (message.type === 'assistance.skipped') {
        if (contextEpochRef.current !== epoch || !isContextCurrent()) {
          return;
        }
        const hadPending = Boolean(snapshotRef.current.pendingRequestId);
        if (hadPending) {
          rememberSupersededRequestId(
            supersededRequestIdsRef.current,
            snapshotRef.current.suggestion?.requestId,
          );
        }
        publish({
          phase: 'skipped',
          pendingRequestId: null,
          errorCode: null,
          errorMessage: null,
          // Do not leave the prior answer looking like it answered the skipped turn.
          ...(hadPending ? { suggestion: null } : {}),
        });
        return;
      }
      if (message.type === 'assistance.error') {
        if (contextEpochRef.current !== epoch || !isContextCurrent()) {
          return;
        }
        if (
          message.payload.code === 'ASSISTANCE_STREAM_NOT_FOUND' &&
          !snapshotRef.current.pendingRequestId
        ) {
          return;
        }
        const hadPending = Boolean(snapshotRef.current.pendingRequestId);
        const errorRequestId = message.payload.requestId;
        if (
          errorRequestId &&
          snapshotRef.current.pendingRequestId &&
          errorRequestId !== snapshotRef.current.pendingRequestId &&
          isStaleAssistanceRequest(
            snapshotRef.current,
            errorRequestId,
            supersededRequestIdsRef.current,
          )
        ) {
          return;
        }
        if (hadPending) {
          rememberSupersededRequestId(
            supersededRequestIdsRef.current,
            snapshotRef.current.suggestion?.requestId,
          );
        }
        const errorMessage =
          message.payload.code === 'ASSISTANCE_STREAM_NOT_FOUND'
            ? 'Start listening and let the app capture a question before requesting an answer.'
            : message.payload.code === 'ASSISTANCE_INSUFFICIENT_CONTEXT'
              ? 'The question still looks unfinished. Wait for the full question, then try Suggest answer again.'
              : message.payload.message;
        publish({
          phase: 'error',
          pendingRequestId: null,
          errorCode: message.payload.code,
          errorMessage,
          // Failures must not keep showing the previous answer as if it answered this request.
          ...(hadPending ? { suggestion: null } : {}),
        });
      }
    });
  }, [api, publish, isContextCurrent, noteAssistanceRequestId]);

  useEffect(() => {
    const suggestion = snapshotRef.current.suggestion;
    const latest = transcriptionSnapshot.segments[transcriptionSnapshot.segments.length - 1]?.text;
    if (!spokenAnswerMismatchesVisibleQuestion(suggestion, latest ?? '')) {
      return;
    }
    if (suggestion?.streaming && snapshotRef.current.pendingRequestId === suggestion.requestId) {
      return;
    }
    publish({
      suggestion: null,
      phase: snapshotRef.current.pendingRequestId ? snapshotRef.current.phase : 'idle',
    });
  }, [publish, transcriptionSnapshot.segments, snapshot.suggestion]);

  useEffect(() => {
    if (!authenticated) {
      reset();
    }
  }, [authenticated, reset]);

  /**
   * M30: clear turn/answer context for a new conversation session without wiping saved prefs.
   * Call `bindConversationSessionGeneration` after the new session identity is established.
   */
  const clearConversationContext = useCallback(() => {
    generationRef.current += 1;
    contextEpochRef.current += 1;
    requestStartedAtRef.current.clear();
    firstDeltaLoggedRef.current.clear();
    publish({
      suggestion: null,
      answerHistory: [],
      phase: 'idle',
      errorCode: null,
      errorMessage: null,
      pendingRequestId: null,
      screenContextSummary: null,
    });
  }, [publish]);

  useEffect(() => {
    if (transcriptionSnapshot.streamPhase === 'stopped' || !transcriptionSnapshot.streamId) {
      if (
        snapshotRef.current.phase === 'evaluating' ||
        snapshotRef.current.phase === 'generating' ||
        snapshotRef.current.phase === 'awaiting_continuation'
      ) {
        publish({
          phase: 'idle',
          pendingRequestId: null,
        });
      }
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
    async (
      next: DesktopAssistanceSnapshot,
      options?: { clearScreenContext?: boolean },
    ) => {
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
      const payload = toConfigurePayload(next, options);
      return api.assistance.configure({
        streamId: transcriptionSnapshot.streamId,
        ...payload,
      });
    },
    [
      api,
      realtimeSnapshot.phase,
      transcriptionSnapshot.streamId,
      transcriptionSnapshot.streamPhase,
    ],
  );

  /** Publish live-screen understanding into session assistance context (and sync to API when listening). */
  const setScreenContextSummary = useCallback(
    (summary: string | null) => {
      const nextSummary = summary?.trim() ? summary.trim().slice(0, 2_500) : null;
      const next = {
        ...snapshotRef.current,
        screenContextSummary: nextSummary,
      };
      publish({ screenContextSummary: nextSummary });
      // Explicit clear must send '' so the API drops stored screen context.
      void syncConfigure(next, { clearScreenContext: nextSummary === null });
    },
    [publish, syncConfigure],
  );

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
    const current = snapshotRef.current;
    if (current.automaticEnabled && !current.disclosureAcknowledged) {
      setShowDisclosure(true);
    }
    void syncConfigure(current);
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
      persistPreferences(next);
      await syncConfigure(next);
    },
    [publish, syncConfigure],
  );

  const setResponseStyle = useCallback(
    async (responseStyle: DesktopAssistanceSnapshot['responseStyle']) => {
      const next = { ...snapshotRef.current, responseStyle };
      publish({ responseStyle });
      persistPreferences(next);
      await syncConfigure(next);
    },
    [publish, syncConfigure],
  );

  const setOutputLanguage = useCallback(
    async (outputLanguage: string) => {
      const next = { ...snapshotRef.current, outputLanguage };
      publish({ outputLanguage });
      persistPreferences(next);
      await syncConfigure(next);
    },
    [publish, syncConfigure],
  );

  /** M32: transcription language preference — does not change reply language or configure payload. */
  const setInputLanguage = useCallback((inputLanguage: string) => {
    const next = { ...snapshotRef.current, inputLanguage };
    publish({ inputLanguage });
    persistPreferences(next);
  }, [publish]);

  const requestEnableAutomatic = useCallback(() => {
    if (!snapshotRef.current.disclosureAcknowledged) {
      setShowDisclosure(true);
      return;
    }
    void (async () => {
      const next = { ...snapshotRef.current, automaticEnabled: true };
      publish({ automaticEnabled: true });
      persistPreferences(next);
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
    persistPreferences(next);
    await syncConfigure(next);
  }, [publish, syncConfigure]);

  const disableAutomatic = useCallback(async () => {
    const next = { ...snapshotRef.current, automaticEnabled: false };
    publish({ automaticEnabled: false });
    persistPreferences(next);
    await syncConfigure(next);
  }, [publish, syncConfigure]);

  const cancelDisclosure = useCallback(() => {
    setShowDisclosure(false);
    if (!snapshotRef.current.disclosureAcknowledged && snapshotRef.current.automaticEnabled) {
      const next = { ...snapshotRef.current, automaticEnabled: false };
      publish({ automaticEnabled: false });
      persistPreferences(next);
      void syncConfigure(next);
    }
  }, [publish, syncConfigure]);

  const requestAssistance = useCallback(
    async (instruction?: string) => {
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
      noteAssistanceRequestId(requestId);
      supersedeSeenExcept(
        supersededRequestIdsRef.current,
        seenRequestIdsRef.current,
        requestId,
      );
      publish({
        pendingRequestId: requestId,
        phase: 'generating',
        // Clear immediately so the previous answer cannot appear to answer this request.
        suggestion: null,
        errorCode: null,
        errorMessage: null,
      });
      await syncConfigure(snapshotRef.current);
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
        instruction,
      });
      if (!result.ok) {
        publish({
          phase: 'error',
          pendingRequestId: null,
          suggestion: null,
          errorCode: 'ASSISTANCE_INTERNAL_ERROR',
          errorMessage: result.message ?? 'Unable to request a suggestion.',
        });
      }
    },
    [
      api,
      noteAssistanceRequestId,
      publish,
      syncConfigure,
      transcriptionSnapshot.segments.length,
      transcriptionSnapshot.streamId,
      transcriptionSnapshot.streamPhase,
    ],
  );

  const suggestResponse = useCallback(async () => {
    await requestAssistance();
  }, [requestAssistance]);

  const requestMeetingSummary = useCallback(async () => {
    await requestAssistance(MEETING_SUMMARY_INSTRUCTION);
  }, [requestAssistance]);

  const requestMeetingActionItems = useCallback(async () => {
    await requestAssistance(MEETING_ACTION_ITEMS_INSTRUCTION);
  }, [requestAssistance]);

  const requestClientClarifyRequirements = useCallback(async () => {
    await requestAssistance(CLIENT_CLARIFY_REQUIREMENTS_INSTRUCTION);
  }, [requestAssistance]);

  const requestClientFollowUpDraft = useCallback(async () => {
    await requestAssistance(CLIENT_FOLLOW_UP_DRAFT_INSTRUCTION);
  }, [requestAssistance]);

  const copySuggestion = useCallback(async () => {
    const current = snapshotRef.current;
    const text =
      current.suggestion?.suggestedReply ||
      current.answerHistory[current.answerHistory.length - 1]?.suggestedReply;
    if (!api || !text) {
      return { ok: false as const };
    }
    return api.assistance.copyText(text);
  }, [api]);

  const dismissSuggestion = useCallback(() => {
    publish({
      suggestion: null,
      answerHistory: [],
      phase: 'idle',
      errorCode: null,
      errorMessage: null,
      pendingRequestId: null,
    });
  }, [publish]);

  /** Apply an explicit M27–M29 screen result to the answer panel. */
  const applyVisionSuggestion = useCallback(
    (input: {
      readonly suggestionId: string;
      readonly requestId: string;
      readonly suggestedReply: string;
      readonly responseLanguage?: string;
      readonly requiresPersonalization: boolean;
      readonly sourceQuestionText: string;
      /** Optional M30 session generation captured when the screen request started. */
      readonly sessionGeneration?: number;
      /** Optional M31 request kind for history (defaults to vision). */
      readonly requestKind?: 'vision' | 'screen_coding' | 'screen_debugging';
    }) => {
      if (
        input.sessionGeneration !== undefined &&
        getSessionGenerationRef.current &&
        input.sessionGeneration !== getSessionGenerationRef.current()
      ) {
        return;
      }
      if (!isContextCurrent()) {
        return;
      }
      generationRef.current += 1;
      const completed: DesktopAssistanceSuggestion = {
        suggestionId: input.suggestionId,
        requestId: input.requestId,
        suggestedReply: input.suggestedReply,
        responseLanguage: input.responseLanguage,
        triggerType: 'request',
        requiresPersonalization: input.requiresPersonalization,
        automatic: false,
        sourceSegmentIds: [],
        questionId: input.suggestionId,
        sourceQuestionText: input.sourceQuestionText,
        streaming: false,
      };
      setSnapshot((current) => {
        const history = [
          ...current.answerHistory.filter((item) => item.suggestionId !== completed.suggestionId),
          completed,
        ].slice(-MAX_ASSISTANCE_ANSWER_HISTORY);
        const next = {
          ...current,
          phase: 'completed' as const,
          suggestion: completed,
          answerHistory: history,
          pendingRequestId: null,
          errorCode: null,
          errorMessage: null,
        };
        snapshotRef.current = next;
        return next;
      });
      const questionText = input.sourceQuestionText.trim();
      if (questionText && input.suggestedReply.trim()) {
        onPersistHistoryTurnRef.current?.({
          requestId: input.requestId,
          turnId: input.suggestionId,
          questionText,
          answerText: input.suggestedReply,
          conversationMode: snapshotRef.current.conversationMode,
          requestKind: input.requestKind ?? 'vision',
          triggerType: 'request',
          automatic: false,
        });
      }
    },
    [isContextCurrent],
  );

  /** Re-bind assistance stale guards to the new conversation session generation after reset. */
  const bindConversationSessionGeneration = useCallback((generation?: number) => {
    boundSessionGenerationRef.current =
      generation ??
      getSessionGenerationRef.current?.() ??
      boundSessionGenerationRef.current;
  }, []);

  const statusLabel = useMemo(() => {
    switch (snapshot.phase) {
      case 'evaluating':
        return 'Checking question…';
      case 'awaiting_continuation':
        return 'Waiting for the question to finish…';
      case 'generating':
        return 'Generating answer…';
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
    setInputLanguage,
    requestEnableAutomatic,
    acknowledgeDisclosureAndEnable,
    cancelDisclosure,
    disableAutomatic,
    suggestResponse,
    requestMeetingSummary,
    requestMeetingActionItems,
    requestClientClarifyRequirements,
    requestClientFollowUpDraft,
    copySuggestion,
    dismissSuggestion,
    clearConversationContext,
    bindConversationSessionGeneration,
    applyVisionSuggestion,
    setScreenContextSummary,
    reset,
  };
}
