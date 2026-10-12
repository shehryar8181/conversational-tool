import { useCallback, useEffect, useRef, useState } from 'react';

import type { DesktopAPI } from '../../../../shared/types/desktop-api.js';
import type { DesktopAssistanceSnapshot } from '../../../../shared/types/assistance-types.js';
import type { DesktopScreenCaptureSnapshot } from '../../../../shared/types/screen-capture-types.js';
import type {
  DesktopScreenVisionSnapshot,
  ScreenVisionUnderstandResult,
} from '../../../../shared/types/screen-vision-types.js';
import { INITIAL_SCREEN_VISION_SNAPSHOT } from '../../../../shared/types/screen-vision-types.js';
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
}

export interface UseDesktopScreenVisionOptions {
  readonly api: DesktopAPI | null;
  readonly authenticated: boolean;
  readonly screenCaptureSnapshot: DesktopScreenCaptureSnapshot;
  readonly getCapturePngBytes: () => Uint8Array | null;
  readonly assistanceSnapshot: DesktopAssistanceSnapshot;
  readonly onVisionSuggestion: (suggestion: VisionSuggestionPayload) => void;
}

export function useDesktopScreenVision({
  api,
  authenticated,
  screenCaptureSnapshot,
  getCapturePngBytes,
  assistanceSnapshot,
  onVisionSuggestion,
}: UseDesktopScreenVisionOptions) {
  const [snapshot, setSnapshot] = useState<DesktopScreenVisionSnapshot>(() => ({
    ...INITIAL_SCREEN_VISION_SNAPSHOT,
    disclosureAcknowledged: loadVisionDisclosureAcknowledged(),
  }));
  const [showDisclosure, setShowDisclosure] = useState(false);
  const disposedRef = useRef(false);
  const requestGenerationRef = useRef(0);
  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;

  useEffect(() => {
    disposedRef.current = false;
    return () => {
      disposedRef.current = true;
    };
  }, []);

  useEffect(() => {
    if (!authenticated) {
      requestGenerationRef.current += 1;
      setShowDisclosure(false);
      setSnapshot({
        ...INITIAL_SCREEN_VISION_SNAPSHOT,
        disclosureAcknowledged: loadVisionDisclosureAcknowledged(),
      });
    }
  }, [authenticated]);

  // Clear vision analysis association when capture is cleared or replaced.
  useEffect(() => {
    const captureId = screenCaptureSnapshot.capture?.captureId ?? null;
    if (!captureId) {
      requestGenerationRef.current += 1;
      setShowDisclosure(false);
      setSnapshot((prev) => ({
        ...prev,
        phase: 'idle',
        pendingRequestId: null,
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
    setShowDisclosure(false);
    setSnapshot((prev) => ({
      ...prev,
      phase: 'idle',
      errorMessage: null,
      errorCode: null,
    }));
  }, []);

  const runUnderstand = useCallback(async () => {
    if (!api?.screenVision || !authenticated) {
      return;
    }
    const capture = screenCaptureSnapshot.capture;
    const pngBytes = getCapturePngBytes();
    if (!capture || !pngBytes) {
      setSnapshot((prev) => ({
        ...prev,
        phase: 'error',
        errorCode: 'no_capture',
        errorMessage: 'Capture a screen or window before analyzing.',
      }));
      return;
    }

    const generation = ++requestGenerationRef.current;
    const requestId = randomUUID();
    setSnapshot((prev) => ({
      ...prev,
      phase: 'analyzing',
      pendingRequestId: requestId,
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
        conversationMode: assistanceSnapshot.conversationMode,
        responseStyle: assistanceSnapshot.responseStyle,
        outputLanguage: assistanceSnapshot.outputLanguage,
      });
    } catch {
      if (disposedRef.current || requestGenerationRef.current !== generation) {
        return;
      }
      setSnapshot((prev) => ({
        ...prev,
        phase: 'error',
        pendingRequestId: null,
        errorCode: 'failed',
        errorMessage: 'Unable to analyze the screenshot. Try again.',
      }));
      return;
    }

    if (disposedRef.current || requestGenerationRef.current !== generation) {
      return;
    }

    // Stale if capture changed while in flight
    if (screenCaptureSnapshot.capture?.captureId !== capture.captureId) {
      setSnapshot((prev) => ({
        ...prev,
        phase: 'idle',
        pendingRequestId: null,
        errorMessage: null,
        errorCode: null,
      }));
      return;
    }

    if (!result.ok || !result.answerText || !result.answerId) {
      setSnapshot((prev) => ({
        ...prev,
        phase: 'error',
        pendingRequestId: null,
        errorCode: result.code ?? 'failed',
        errorMessage: result.message ?? 'Unable to analyze the screenshot.',
      }));
      return;
    }

    onVisionSuggestion({
      suggestionId: result.answerId,
      requestId: result.requestId ?? requestId,
      suggestedReply: result.answerText,
      responseLanguage: result.responseLanguage,
      requiresPersonalization: Boolean(result.requiresPersonalization),
      captureId: capture.captureId,
      sourceQuestionText: 'Understand this screenshot',
    });

    setSnapshot((prev) => ({
      ...prev,
      phase: 'ready',
      pendingRequestId: null,
      lastCaptureId: capture.captureId,
      errorMessage: null,
      errorCode: null,
    }));
  }, [
    api,
    authenticated,
    screenCaptureSnapshot.capture,
    getCapturePngBytes,
    assistanceSnapshot.conversationMode,
    assistanceSnapshot.responseStyle,
    assistanceSnapshot.outputLanguage,
    onVisionSuggestion,
  ]);

  const requestUnderstand = useCallback(async () => {
    if (!authenticated) {
      return;
    }
    if (!screenCaptureSnapshot.capture || !getCapturePngBytes()) {
      setSnapshot((prev) => ({
        ...prev,
        phase: 'error',
        errorCode: 'no_capture',
        errorMessage: 'Capture a screen or window before analyzing.',
      }));
      return;
    }
    if (snapshotRef.current.phase === 'analyzing' || snapshotRef.current.phase === 'preparing') {
      return;
    }
    if (!snapshotRef.current.disclosureAcknowledged) {
      setSnapshot((prev) => ({ ...prev, phase: 'awaiting_consent' }));
      setShowDisclosure(true);
      return;
    }
    await runUnderstand();
  }, [authenticated, screenCaptureSnapshot.capture, getCapturePngBytes, runUnderstand]);

  const acknowledgeAndUnderstand = useCallback(async () => {
    acknowledgeDisclosure();
    await runUnderstand();
  }, [acknowledgeDisclosure, runUnderstand]);

  return {
    snapshot,
    showDisclosure,
    canUnderstand: Boolean(
      authenticated &&
        screenCaptureSnapshot.capture &&
        snapshot.phase !== 'analyzing' &&
        snapshot.phase !== 'preparing',
    ),
    requestUnderstand,
    acknowledgeAndUnderstand,
    cancelDisclosure,
  };
}
