import { useCallback, useEffect, useRef, useState } from 'react';

import type { DesktopAPI } from '../../../../shared/types/desktop-api.js';
import type {
  DesktopLanguageBarrierSnapshot,
  LanguageBarrierSuggestedReply,
  LanguageBarrierTranslationEntry,
} from '../../../../shared/types/language-barrier-types.js';
import { INITIAL_LANGUAGE_BARRIER_SNAPSHOT } from '../../../../shared/types/language-barrier-types.js';
import type { DesktopTranscriptionSnapshot } from '../../../../shared/types/transcription-types.js';
import { randomUUID } from '../../../lib/random-uuid.js';
import {
  loadLanguageBarrierPreferences,
  saveLanguageBarrierPreferences,
} from '../lib/language-barrier-preferences.js';

const MAX_TRANSLATIONS = 40;
const MIN_UTTERANCE_CHARS = 2;

export interface UseDesktopLanguageBarrierOptions {
  readonly api: DesktopAPI | null;
  readonly authenticated: boolean;
  readonly transcriptionSnapshot: DesktopTranscriptionSnapshot;
  readonly conversationSessionId: string | null;
  readonly conversationSessionGeneration: number;
  /** M32 input language preference (used when LB source is `auto`). */
  readonly inputLanguagePreference: string;
}

function resolveSourceLanguage(
  preference: string,
  inputLanguagePreference: string,
  segmentLanguage: string | undefined,
): string | null {
  if (preference && preference !== 'auto') {
    return preference;
  }
  if (segmentLanguage?.trim()) {
    return segmentLanguage.trim();
  }
  if (inputLanguagePreference && inputLanguagePreference !== 'auto') {
    return inputLanguagePreference;
  }
  return null;
}

function resolvePhase(
  enabled: boolean,
  paused: boolean,
  pending: boolean,
  suggesting: boolean,
  hasError: boolean,
): DesktopLanguageBarrierSnapshot['phase'] {
  if (!enabled) {
    return 'idle';
  }
  if (suggesting) {
    return 'suggesting';
  }
  if (pending) {
    return 'translating';
  }
  if (paused) {
    return 'paused';
  }
  if (hasError) {
    return 'error';
  }
  return 'active';
}

/**
 * M33 Language Barrier Assistance — desktop-owned transient translation state.
 *
 * Orchestration rule: automatic translation of finalized segments runs only when
 * enabled and not paused. It never writes into the transcript store, never creates
 * conversation turns, and never triggers M15 question detection. Ordinary M17
 * automatic answers remain independently controlled by assistance.automaticEnabled.
 */
export function useDesktopLanguageBarrier({
  api,
  authenticated,
  transcriptionSnapshot,
  conversationSessionId,
  conversationSessionGeneration,
  inputLanguagePreference,
}: UseDesktopLanguageBarrierOptions) {
  const prefs = loadLanguageBarrierPreferences();
  const [snapshot, setSnapshot] = useState<DesktopLanguageBarrierSnapshot>(() => ({
    ...INITIAL_LANGUAGE_BARRIER_SNAPSHOT,
    enabled: prefs.enabled,
    sourceLanguage: prefs.sourceLanguage,
    comprehensionLanguage: prefs.comprehensionLanguage,
    replyLanguage: prefs.replyLanguage,
    phase: prefs.enabled ? 'active' : 'idle',
    conversationSessionId,
  }));
  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;

  const seenKeysRef = useRef<Set<string>>(new Set());
  const inFlightRef = useRef<Map<string, string>>(new Map());
  const abortEpochRef = useRef(0);
  const sessionGenerationRef = useRef(conversationSessionGeneration);
  const suggestInFlightRef = useRef(false);

  const publish = useCallback((patch: Partial<DesktopLanguageBarrierSnapshot>) => {
    setSnapshot((prev) => {
      const merged = { ...prev, ...patch };
      const next: DesktopLanguageBarrierSnapshot = {
        ...merged,
        phase: resolvePhase(
          merged.enabled,
          merged.paused,
          Boolean(merged.pendingSegmentId),
          suggestInFlightRef.current,
          Boolean(merged.errorCode && merged.enabled),
        ),
      };
      snapshotRef.current = next;
      return next;
    });
  }, []);

  const clearTranslations = useCallback(() => {
    abortEpochRef.current += 1;
    seenKeysRef.current.clear();
    inFlightRef.current.clear();
    suggestInFlightRef.current = false;
    publish({
      translations: [],
      suggestedReply: null,
      pendingSegmentId: null,
      errorMessage: null,
      errorCode: null,
    });
  }, [publish]);

  // Session reset / identity change — drop transient translations.
  useEffect(() => {
    if (sessionGenerationRef.current !== conversationSessionGeneration) {
      sessionGenerationRef.current = conversationSessionGeneration;
      clearTranslations();
    }
    publish({ conversationSessionId });
  }, [conversationSessionGeneration, conversationSessionId, clearTranslations, publish]);

  useEffect(() => {
    if (!authenticated) {
      clearTranslations();
      publish({ enabled: false, paused: false, phase: 'idle' });
    }
  }, [authenticated, clearTranslations, publish]);

  const setEnabled = useCallback(
    (enabled: boolean) => {
      saveLanguageBarrierPreferences({ enabled });
      if (!enabled) {
        abortEpochRef.current += 1;
        inFlightRef.current.clear();
        suggestInFlightRef.current = false;
        const next = {
          ...snapshotRef.current,
          enabled: false,
          paused: false,
          pendingSegmentId: null,
          suggestedReply: null,
          errorMessage: null,
          errorCode: null,
        };
        // Keep ref in sync for same-tick callers (e.g. setPaused after setEnabled).
        snapshotRef.current = next;
        publish({
          enabled: false,
          paused: false,
          pendingSegmentId: null,
          suggestedReply: null,
          errorMessage: null,
          errorCode: null,
        });
        return;
      }
      snapshotRef.current = {
        ...snapshotRef.current,
        enabled: true,
        paused: false,
        errorMessage: null,
        errorCode: null,
      };
      publish({
        enabled: true,
        paused: false,
        errorMessage: null,
        errorCode: null,
      });
    },
    [publish],
  );

  const setPaused = useCallback(
    (paused: boolean) => {
      if (!snapshotRef.current.enabled) {
        return;
      }
      if (paused) {
        // Do not schedule new automatic translations; in-flight may still complete.
        snapshotRef.current = { ...snapshotRef.current, paused: true };
        publish({ paused: true });
        return;
      }
      snapshotRef.current = {
        ...snapshotRef.current,
        paused: false,
        errorMessage: null,
        errorCode: null,
      };
      publish({ paused: false, errorMessage: null, errorCode: null });
    },
    [publish],
  );

  const setSourceLanguage = useCallback(
    (sourceLanguage: string) => {
      saveLanguageBarrierPreferences({ sourceLanguage });
      publish({ sourceLanguage });
    },
    [publish],
  );

  const setComprehensionLanguage = useCallback(
    (comprehensionLanguage: string) => {
      saveLanguageBarrierPreferences({ comprehensionLanguage });
      publish({ comprehensionLanguage });
      // Boundary: completed translations keep their original pair; only future requests use the new pair.
    },
    [publish],
  );

  const setReplyLanguage = useCallback(
    (replyLanguage: string) => {
      saveLanguageBarrierPreferences({ replyLanguage });
      publish({ replyLanguage });
    },
    [publish],
  );

  const upsertTranslation = useCallback(
    (entry: LanguageBarrierTranslationEntry) => {
      setSnapshot((prev) => {
        const without = prev.translations.filter((item) => item.segmentId !== entry.segmentId);
        const translations = [entry, ...without].slice(0, MAX_TRANSLATIONS);
        const pendingSegmentId =
          entry.status === 'pending'
            ? entry.segmentId
            : prev.pendingSegmentId === entry.segmentId
              ? null
              : prev.pendingSegmentId;
        const errorMessage = entry.status === 'failed' ? entry.errorMessage : prev.errorMessage;
        const errorCode = entry.status === 'failed' ? 'failed' : prev.errorCode;
        const next: DesktopLanguageBarrierSnapshot = {
          ...prev,
          translations,
          pendingSegmentId,
          errorMessage,
          errorCode,
          phase: resolvePhase(
            prev.enabled,
            prev.paused,
            Boolean(pendingSegmentId),
            suggestInFlightRef.current,
            Boolean(errorCode && prev.enabled),
          ),
        };
        snapshotRef.current = next;
        return next;
      });
    },
    [],
  );

  const translateSegment = useCallback(
    async (input: {
      readonly segmentId: string;
      readonly text: string;
      readonly segmentLanguage?: string;
      readonly manual?: boolean;
    }) => {
      if (!api || !authenticated) {
        return;
      }
      const current = snapshotRef.current;
      if (!current.enabled) {
        return;
      }
      if (!input.manual && current.paused) {
        return;
      }

      const targetLanguage = current.comprehensionLanguage;
      if (!targetLanguage || targetLanguage === 'auto' || targetLanguage === 'same') {
        publish({
          errorMessage: 'Choose a concrete comprehension language before translating.',
          errorCode: 'invalid_request',
        });
        return;
      }

      const text = input.text.trim();
      if (text.length < MIN_UTTERANCE_CHARS) {
        return;
      }

      const dedupeKey = `${input.segmentId}:${targetLanguage}`;
      if (seenKeysRef.current.has(dedupeKey) || inFlightRef.current.has(dedupeKey)) {
        return;
      }

      const requestId = randomUUID();
      const epoch = abortEpochRef.current;
      const sessionIdAtStart = conversationSessionId;
      const generationAtStart = conversationSessionGeneration;
      const sourceLanguage = resolveSourceLanguage(
        current.sourceLanguage,
        inputLanguagePreference,
        input.segmentLanguage,
      );

      inFlightRef.current.set(dedupeKey, requestId);
      upsertTranslation({
        segmentId: input.segmentId,
        requestId,
        originalText: text,
        translatedText: null,
        sourceLanguage,
        targetLanguage,
        ambiguityNote: null,
        status: 'pending',
        errorMessage: null,
        createdAt: Date.now(),
      });

      const result = await api.languageBarrier.translate({
        requestId,
        sourceText: text,
        sourceLanguage,
        targetLanguage,
        conversationSessionId: sessionIdAtStart ?? undefined,
        sourceSegmentId: input.segmentId,
      });

      inFlightRef.current.delete(dedupeKey);

      // Stale guards: session reset, feature stopped, or superseded.
      if (
        epoch !== abortEpochRef.current ||
        generationAtStart !== conversationSessionGeneration ||
        sessionIdAtStart !== conversationSessionId ||
        !snapshotRef.current.enabled
      ) {
        return;
      }

      if (!result.ok || !result.translatedText || !result.originalText) {
        upsertTranslation({
          segmentId: input.segmentId,
          requestId,
          originalText: text,
          translatedText: null,
          sourceLanguage,
          targetLanguage,
          ambiguityNote: null,
          status: 'failed',
          errorMessage: result.message ?? 'Translation failed.',
          createdAt: Date.now(),
        });
        return;
      }

      seenKeysRef.current.add(dedupeKey);
      upsertTranslation({
        segmentId: input.segmentId,
        requestId: result.requestId ?? requestId,
        originalText: result.originalText,
        translatedText: result.translatedText,
        sourceLanguage: result.sourceLanguage ?? sourceLanguage,
        targetLanguage: result.targetLanguage ?? targetLanguage,
        ambiguityNote: result.ambiguityNote ?? null,
        status: result.status === 'skipped_same_language' ? 'skipped_same_language' : 'completed',
        errorMessage: null,
        createdAt: Date.now(),
      });
      publish({ errorMessage: null, errorCode: null });
    },
    [
      api,
      authenticated,
      conversationSessionGeneration,
      conversationSessionId,
      inputLanguagePreference,
      publish,
      upsertTranslation,
    ],
  );

  // Watch finalized segments — never translate partials by default.
  useEffect(() => {
    const current = snapshotRef.current;
    if (!current.enabled || current.paused || !authenticated || !api) {
      return;
    }
    const finals = transcriptionSnapshot.segments.filter((segment) => segment.isFinal);
    for (const segment of finals) {
      const text = segment.text.trim();
      if (text.length < MIN_UTTERANCE_CHARS) {
        continue;
      }
      void translateSegment({
        segmentId: segment.segmentId,
        text,
        segmentLanguage: segment.language,
      });
    }
  }, [
    api,
    authenticated,
    transcriptionSnapshot.segments,
    translateSegment,
    snapshot.enabled,
    snapshot.paused,
    snapshot.comprehensionLanguage,
  ]);

  const retryTranslation = useCallback(
    (segmentId: string) => {
      const entry = snapshotRef.current.translations.find((item) => item.segmentId === segmentId);
      if (!entry) {
        return;
      }
      const key = `${segmentId}:${snapshotRef.current.comprehensionLanguage}`;
      seenKeysRef.current.delete(key);
      inFlightRef.current.delete(key);
      void translateSegment({
        segmentId,
        text: entry.originalText,
        segmentLanguage: entry.sourceLanguage ?? undefined,
        manual: true,
      });
    },
    [translateSegment],
  );

  const translateLatestManual = useCallback(() => {
    const finals = transcriptionSnapshot.segments.filter((segment) => segment.isFinal);
    const latest = finals[finals.length - 1];
    if (!latest) {
      publish({
        errorMessage: 'No finalized transcript yet. Start listening first.',
        errorCode: 'invalid_request',
      });
      return;
    }
    const key = `${latest.segmentId}:${snapshotRef.current.comprehensionLanguage}`;
    seenKeysRef.current.delete(key);
    inFlightRef.current.delete(key);
    void translateSegment({
      segmentId: latest.segmentId,
      text: latest.text,
      segmentLanguage: latest.language,
      manual: true,
    });
  }, [publish, transcriptionSnapshot.segments, translateSegment]);

  const suggestReply = useCallback(
    async (userInstruction: string, segmentId?: string | null) => {
      if (!api || !authenticated || !snapshotRef.current.enabled) {
        return;
      }
      const instruction = userInstruction.trim();
      if (!instruction) {
        publish({
          errorMessage: 'Enter an instruction for the suggested reply.',
          errorCode: 'invalid_request',
        });
        return;
      }
      if (suggestInFlightRef.current) {
        return;
      }

      const entry =
        (segmentId
          ? snapshotRef.current.translations.find((item) => item.segmentId === segmentId)
          : snapshotRef.current.translations[0]) ?? null;
      if (!entry?.originalText) {
        publish({
          errorMessage: 'Translate an utterance before requesting a suggested reply.',
          errorCode: 'invalid_request',
        });
        return;
      }

      const replyLanguage = snapshotRef.current.replyLanguage;
      if (!replyLanguage || replyLanguage === 'auto' || replyLanguage === 'same') {
        publish({
          errorMessage: 'Choose a concrete reply language before suggesting a reply.',
          errorCode: 'invalid_request',
        });
        return;
      }

      const requestId = randomUUID();
      const epoch = abortEpochRef.current;
      const generationAtStart = conversationSessionGeneration;
      suggestInFlightRef.current = true;
      publish({ pendingSegmentId: snapshotRef.current.pendingSegmentId });

      const result = await api.languageBarrier.suggestReply({
        requestId,
        originalUtterance: entry.originalText,
        translatedUtterance: entry.translatedText,
        userInstruction: instruction,
        replyLanguage,
        explanationLanguage: snapshotRef.current.comprehensionLanguage,
        conversationSessionId: conversationSessionId ?? undefined,
        sourceSegmentId: entry.segmentId,
      });

      suggestInFlightRef.current = false;

      if (
        epoch !== abortEpochRef.current ||
        generationAtStart !== conversationSessionGeneration ||
        !snapshotRef.current.enabled
      ) {
        return;
      }

      if (!result.ok || !result.replyText || !result.suggestionId) {
        publish({
          errorMessage: result.message ?? 'Suggested reply failed.',
          errorCode: result.code ?? 'failed',
        });
        return;
      }

      const suggestedReply: LanguageBarrierSuggestedReply = {
        suggestionId: result.suggestionId,
        requestId: result.requestId ?? requestId,
        segmentId: entry.segmentId,
        replyText: result.replyText,
        explanationText: result.explanationText ?? null,
        replyLanguage: result.replyLanguage ?? replyLanguage,
        createdAt: Date.now(),
      };
      publish({
        suggestedReply,
        errorMessage: null,
        errorCode: null,
      });
    },
    [api, authenticated, conversationSessionGeneration, conversationSessionId, publish],
  );

  const clearSuggestedReply = useCallback(() => {
    publish({ suggestedReply: null });
  }, [publish]);

  return {
    snapshot,
    setEnabled,
    setPaused,
    setSourceLanguage,
    setComprehensionLanguage,
    setReplyLanguage,
    retryTranslation,
    translateLatestManual,
    suggestReply,
    clearSuggestedReply,
    clearTranslations,
  };
}
