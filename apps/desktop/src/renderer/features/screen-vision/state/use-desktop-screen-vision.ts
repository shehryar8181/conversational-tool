import { useCallback, useEffect, useRef, useState } from 'react';

import type { DesktopAPI } from '../../../../shared/types/desktop-api.js';
import type { DesktopAssistanceSnapshot } from '../../../../shared/types/assistance-types.js';
import type { DesktopScreenCaptureSnapshot } from '../../../../shared/types/screen-capture-types.js';
import type {
  DesktopScreenVisionSnapshot,
  ScreenVisionPendingAction,
  ScreenVisionUnderstandResult,
} from '../../../../shared/types/screen-vision-types.js';
import {
  DEFAULT_LIVE_SCREEN_CONTEXT_UI_INSTRUCTION,
  DEFAULT_SCREEN_CODING_UI_INSTRUCTION,
  DEFAULT_SCREEN_DEBUGGING_UI_INSTRUCTION,
  INITIAL_SCREEN_VISION_SNAPSHOT,
} from '../../../../shared/types/screen-vision-types.js';
import { randomUUID } from '../../../lib/random-uuid.js';
import {
  loadVisionDisclosureAcknowledged,
  saveVisionDisclosureAcknowledged,
} from '../lib/vision-disclosure.js';

export interface VisionSuggestionPayload {
  readonly suggestionId: string;
  readonly requestId: string;
  readonly suggestedReply: string;
  readonly responseLanguage?: string;
  readonly requiresPersonalization: boolean;
  readonly captureId: string;
  readonly sourceQuestionText: string;
  /** M30 session generation captured when the screen request started. */
  readonly sessionGeneration?: number;
  /** M31 history request kind. */
  readonly requestKind?: 'vision' | 'screen_coding' | 'screen_debugging';
}

export interface UseDesktopScreenVisionOptions {
  readonly api: DesktopAPI | null;
  readonly authenticated: boolean;
  readonly screenCaptureSnapshot: DesktopScreenCaptureSnapshot;
  readonly getCapturePngBytes: () => Uint8Array | null;
  readonly assistanceSnapshot: DesktopAssistanceSnapshot;
  readonly onVisionSuggestion: (suggestion: VisionSuggestionPayload) => void;
  /** Called when live analysis produces updated session screen context (no image bytes). */
  readonly onScreenContextUpdate?: (summary: string | null) => void;
  readonly getConversationSessionGeneration?: () => number;
}

export function useDesktopScreenVision({
  api,
  authenticated,
  screenCaptureSnapshot,
  getCapturePngBytes,
  assistanceSnapshot,
  onVisionSuggestion,
  onScreenContextUpdate,
  getConversationSessionGeneration,
}: UseDesktopScreenVisionOptions) {
  const [snapshot, setSnapshot] = useState<DesktopScreenVisionSnapshot>(() => ({
    ...INITIAL_SCREEN_VISION_SNAPSHOT,
    disclosureAcknowledged: loadVisionDisclosureAcknowledged(),
  }));
  const [showDisclosure, setShowDisclosure] = useState(false);
  const [codingInstruction, setCodingInstruction] = useState('');
  const [debuggingInstruction, setDebuggingInstruction] = useState('');
  const disposedRef = useRef(false);
  const requestGenerationRef = useRef(0);
  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;
  const pendingActionRef = useRef<ScreenVisionPendingAction | null>(null);
  const analyzingRef = useRef(false);
  const pendingLiveRerunRef = useRef(false);
  const onScreenContextUpdateRef = useRef(onScreenContextUpdate);
  onScreenContextUpdateRef.current = onScreenContextUpdate;

  useEffect(() => {
    disposedRef.current = false;
    return () => {
      disposedRef.current = true;
    };
  }, []);

  useEffect(() => {
    if (!authenticated) {
      requestGenerationRef.current += 1;
      pendingActionRef.current = null;
      setShowDisclosure(false);
      setCodingInstruction('');
      setDebuggingInstruction('');
      setSnapshot({
        ...INITIAL_SCREEN_VISION_SNAPSHOT,
        disclosureAcknowledged: loadVisionDisclosureAcknowledged(),
      });
    }
  }, [authenticated]);

  // Clear vision/coding/debugging association when capture is cleared or replaced.
  useEffect(() => {
    const captureId = screenCaptureSnapshot.capture?.captureId ?? null;
    if (!captureId) {
      requestGenerationRef.current += 1;
      pendingActionRef.current = null;
      setShowDisclosure(false);
      setSnapshot((prev) => ({
        ...prev,
        phase: 'idle',
        pendingRequestId: null,
        pendingAction: null,
        lastCaptureId: null,
        errorMessage: null,
        errorCode: null,
      }));
      return;
    }
    if (snapshotRef.current.lastCaptureId && snapshotRef.current.lastCaptureId !== captureId) {
      requestGenerationRef.current += 1;
      setSnapshot((prev) => ({
        ...prev,
        phase: 'idle',
        pendingRequestId: null,
        pendingAction: null,
        lastCaptureId: captureId,
        errorMessage: null,
        errorCode: null,
      }));
    }
  }, [screenCaptureSnapshot.capture?.captureId]);

  const acknowledgeDisclosure = useCallback(() => {
    saveVisionDisclosureAcknowledged(true);
    setSnapshot((prev) => ({ ...prev, disclosureAcknowledged: true }));
    setShowDisclosure(false);
  }, []);

  const cancelDisclosure = useCallback(() => {
    pendingActionRef.current = null;
    setShowDisclosure(false);
    setSnapshot((prev) => ({
      ...prev,
      phase: 'idle',
      pendingAction: null,
      errorMessage: null,
      errorCode: null,
    }));
  }, []);

  const runScreenRequest = useCallback(
    async (
      purpose: ScreenVisionPendingAction,
      options?: {
        readonly instructionOverride?: string;
        readonly contextOnly?: boolean;
      },
    ) => {
      if (!api?.screenVision || !authenticated) {
        return;
      }
      if (analyzingRef.current) {
        if (options?.contextOnly) {
          pendingLiveRerunRef.current = true;
        }
        return;
      }
      const capture = screenCaptureSnapshot.capture;
      const pngBytes = getCapturePngBytes();
      if (!capture || !pngBytes) {
        setSnapshot((prev) => ({
          ...prev,
          phase: 'error',
          pendingAction: null,
          errorCode: 'no_capture',
          errorMessage: 'Capture a screen or window before analyzing.',
        }));
        return;
      }

      analyzingRef.current = true;
      const generation = ++requestGenerationRef.current;
      const requestId = randomUUID();
      const sessionGeneration = getConversationSessionGeneration?.();
      const instruction =
        options?.instructionOverride?.trim() ||
        (purpose === 'coding'
          ? codingInstruction.trim() || DEFAULT_SCREEN_CODING_UI_INSTRUCTION
          : purpose === 'debugging'
            ? debuggingInstruction.trim() || DEFAULT_SCREEN_DEBUGGING_UI_INSTRUCTION
            : options?.contextOnly
              ? DEFAULT_LIVE_SCREEN_CONTEXT_UI_INSTRUCTION
              : undefined);
      const sourceQuestionText =
        purpose === 'coding'
          ? instruction ?? DEFAULT_SCREEN_CODING_UI_INSTRUCTION
          : purpose === 'debugging'
            ? instruction ?? DEFAULT_SCREEN_DEBUGGING_UI_INSTRUCTION
            : options?.contextOnly
              ? 'Live screen context'
              : 'Understand this screenshot';
      const failureMessage =
        purpose === 'coding'
          ? 'Unable to generate screen coding assistance. Try again.'
          : purpose === 'debugging'
            ? 'Unable to generate screen debugging assistance. Try again.'
            : 'Unable to analyze the screenshot. Try again.';

      setSnapshot((prev) => ({
        ...prev,
        phase: 'analyzing',
        pendingRequestId: requestId,
        pendingAction: purpose,
        lastCaptureId: capture.captureId,
        errorMessage: null,
        errorCode: null,
      }));

      let result: ScreenVisionUnderstandResult;
      try {
        result = await api.screenVision.understand({
          requestId,
          captureId: capture.captureId,
          mimeType: 'image/png',
          width: capture.width,
          height: capture.height,
          pngBytes,
          instruction,
          purpose,
          // M28/M29 force mode policy server-side; do not mutate persisted desktop mode.
          conversationMode:
            purpose === 'coding'
              ? 'coding'
              : purpose === 'debugging'
                ? 'debugging'
                : assistanceSnapshot.conversationMode,
          responseStyle: assistanceSnapshot.responseStyle,
          outputLanguage: assistanceSnapshot.outputLanguage,
        });
      } catch {
        if (disposedRef.current || requestGenerationRef.current !== generation) {
          analyzingRef.current = false;
          return;
        }
        analyzingRef.current = false;
        setSnapshot((prev) => ({
          ...prev,
          phase: 'error',
          pendingRequestId: null,
          pendingAction: null,
          errorCode: 'failed',
          errorMessage: failureMessage,
        }));
        return;
      }

      if (disposedRef.current || requestGenerationRef.current !== generation) {
        analyzingRef.current = false;
        return;
      }

      // Stale if capture changed while in flight
      if (screenCaptureSnapshot.capture?.captureId !== capture.captureId) {
        analyzingRef.current = false;
        setSnapshot((prev) => ({
          ...prev,
          phase: 'idle',
          pendingRequestId: null,
          pendingAction: null,
          errorMessage: null,
          errorCode: null,
        }));
        return;
      }

      if (!result.ok || !result.answerText || !result.answerId) {
        analyzingRef.current = false;
        setSnapshot((prev) => ({
          ...prev,
          phase: 'error',
          pendingRequestId: null,
          pendingAction: null,
          errorCode: result.code ?? 'failed',
          errorMessage:
            result.message ??
            (purpose === 'coding'
              ? 'Unable to generate screen coding assistance.'
              : purpose === 'debugging'
                ? 'Unable to generate screen debugging assistance.'
                : 'Unable to analyze the screenshot.'),
        }));
        return;
      }

      if (
        sessionGeneration !== undefined &&
        getConversationSessionGeneration &&
        sessionGeneration !== getConversationSessionGeneration()
      ) {
        analyzingRef.current = false;
        setSnapshot((prev) => ({
          ...prev,
          phase: 'idle',
          pendingRequestId: null,
          pendingAction: null,
          errorMessage: null,
          errorCode: null,
        }));
        return;
      }

      onScreenContextUpdateRef.current?.(result.answerText);

      if (!options?.contextOnly) {
        onVisionSuggestion({
          suggestionId: result.answerId,
          requestId: result.requestId ?? requestId,
          suggestedReply: result.answerText,
          responseLanguage: result.responseLanguage,
          requiresPersonalization: Boolean(result.requiresPersonalization),
          captureId: capture.captureId,
          sourceQuestionText,
          sessionGeneration,
          requestKind:
            purpose === 'coding'
              ? 'screen_coding'
              : purpose === 'debugging'
                ? 'screen_debugging'
                : 'vision',
        });
      }

      analyzingRef.current = false;
      setSnapshot((prev) => ({
        ...prev,
        phase: 'ready',
        pendingRequestId: null,
        pendingAction: null,
        lastCaptureId: capture.captureId,
        errorMessage: null,
        errorCode: null,
      }));

      if (pendingLiveRerunRef.current) {
        pendingLiveRerunRef.current = false;
        void runScreenRequest('understand', {
          contextOnly: true,
          instructionOverride: DEFAULT_LIVE_SCREEN_CONTEXT_UI_INSTRUCTION,
        });
      }
    },
    [
      api,
      authenticated,
      screenCaptureSnapshot.capture,
      getCapturePngBytes,
      codingInstruction,
      debuggingInstruction,
      assistanceSnapshot.conversationMode,
      assistanceSnapshot.responseStyle,
      assistanceSnapshot.outputLanguage,
      onVisionSuggestion,
      getConversationSessionGeneration,
    ],
  );

  const analyzeLiveContext = useCallback(async () => {
    if (!snapshotRef.current.disclosureAcknowledged) {
      pendingActionRef.current = 'understand';
      setSnapshot((prev) => ({
        ...prev,
        phase: 'awaiting_consent',
        pendingAction: 'understand',
      }));
      setShowDisclosure(true);
      return;
    }
    await runScreenRequest('understand', {
      contextOnly: true,
      instructionOverride: DEFAULT_LIVE_SCREEN_CONTEXT_UI_INSTRUCTION,
    });
  }, [runScreenRequest]);

  const cancelInFlight = useCallback(() => {
    requestGenerationRef.current += 1;
    analyzingRef.current = false;
    pendingLiveRerunRef.current = false;
    pendingActionRef.current = null;
    setShowDisclosure(false);
    setSnapshot((prev) => ({
      ...prev,
      phase: 'idle',
      pendingRequestId: null,
      pendingAction: null,
      errorMessage: null,
      errorCode: null,
    }));
    onScreenContextUpdateRef.current?.(null);
  }, []);

  const beginAction = useCallback(
    async (purpose: ScreenVisionPendingAction) => {
      if (!authenticated) {
        return;
      }
      if (!screenCaptureSnapshot.capture || !getCapturePngBytes()) {
        setSnapshot((prev) => ({
          ...prev,
          phase: 'error',
          pendingAction: null,
          errorCode: 'no_capture',
          errorMessage: 'Capture a screen or window before analyzing.',
        }));
        return;
      }
      if (snapshotRef.current.phase === 'analyzing' || snapshotRef.current.phase === 'preparing') {
        return;
      }
      if (!snapshotRef.current.disclosureAcknowledged) {
        pendingActionRef.current = purpose;
        setSnapshot((prev) => ({
          ...prev,
          phase: 'awaiting_consent',
          pendingAction: purpose,
        }));
        setShowDisclosure(true);
        return;
      }
      await runScreenRequest(purpose);
    },
    [authenticated, screenCaptureSnapshot.capture, getCapturePngBytes, runScreenRequest],
  );

  const requestUnderstand = useCallback(async () => {
    await beginAction('understand');
  }, [beginAction]);

  const requestScreenCoding = useCallback(async () => {
    await beginAction('coding');
  }, [beginAction]);

  const requestScreenDebugging = useCallback(async () => {
    await beginAction('debugging');
  }, [beginAction]);

  const acknowledgeAndContinue = useCallback(async () => {
    const purpose = pendingActionRef.current ?? snapshotRef.current.pendingAction ?? 'understand';
    acknowledgeDisclosure();
    pendingActionRef.current = null;
    // Live-screen consent continues as automatic context extraction (not a manual button purpose).
    if (purpose === 'understand') {
      await runScreenRequest('understand', {
        contextOnly: true,
        instructionOverride: DEFAULT_LIVE_SCREEN_CONTEXT_UI_INSTRUCTION,
      });
      return;
    }
    await runScreenRequest(purpose);
  }, [acknowledgeDisclosure, runScreenRequest]);

  const busy =
    snapshot.phase === 'analyzing' || snapshot.phase === 'preparing';
  const canAct = Boolean(authenticated && screenCaptureSnapshot.capture && !busy);

  return {
    snapshot,
    showDisclosure,
    codingInstruction,
    setCodingInstruction,
    debuggingInstruction,
    setDebuggingInstruction,
    canUnderstand: canAct,
    canScreenCode: canAct,
    canScreenDebug: canAct,
    requestUnderstand,
    requestScreenCoding,
    requestScreenDebugging,
    analyzeLiveContext,
    cancelInFlight,
    acknowledgeAndContinue,
    /** @deprecated Prefer acknowledgeAndContinue — kept for existing call sites. */
    acknowledgeAndUnderstand: acknowledgeAndContinue,
    cancelDisclosure,
  };
}
