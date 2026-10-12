import { useCallback, useEffect, useRef, useState } from 'react';

import type { DesktopAPI } from '../../../../shared/types/desktop-api.js';
import type {
  DesktopScreenCaptureImageMeta,
  DesktopScreenCaptureSnapshot,
  ScreenCaptureErrorCode,
} from '../../../../shared/types/screen-capture-types.js';
import { INITIAL_SCREEN_CAPTURE_SNAPSHOT } from '../../../../shared/types/screen-capture-types.js';

export interface UseDesktopScreenCaptureOptions {
  readonly api: DesktopAPI | null;
  readonly authenticated: boolean;
}

function revokePreviewUrl(url: string | null): void {
  if (url && url.startsWith('blob:')) {
    URL.revokeObjectURL(url);
  }
}

function toPreviewUrl(pngBytes: Uint8Array): string {
  const copy = new Uint8Array(pngBytes.byteLength);
  copy.set(pngBytes);
  return URL.createObjectURL(new Blob([copy], { type: 'image/png' }));
}

function toMeta(
  image: DesktopScreenCaptureImageMeta & { readonly pngBytes?: Uint8Array },
): DesktopScreenCaptureImageMeta {
  return {
    captureId: image.captureId,
    sourceId: image.sourceId,
    sourceKind: image.sourceKind,
    sourceLabel: image.sourceLabel,
    width: image.width,
    height: image.height,
    capturedAt: image.capturedAt,
    mimeType: image.mimeType,
    byteLength: image.byteLength,
  };
}

export function useDesktopScreenCapture({ api, authenticated }: UseDesktopScreenCaptureOptions) {
  const [snapshot, setSnapshot] = useState<DesktopScreenCaptureSnapshot>(
    INITIAL_SCREEN_CAPTURE_SNAPSHOT,
  );
  const snapshotRef = useRef(snapshot);
  const disposedRef = useRef(false);
  const operationRef = useRef(0);
  /** Transient full-resolution PNG for explicit Vision Understanding (M27). Not React state. */
  const pngBytesRef = useRef<Uint8Array | null>(null);

  useEffect(() => {
    snapshotRef.current = snapshot;
  }, [snapshot]);

  useEffect(() => {
    disposedRef.current = false;
    return () => {
      disposedRef.current = true;
      revokePreviewUrl(snapshotRef.current.previewUrl);
    };
  }, []);

  const clearCapture = useCallback(() => {
    operationRef.current += 1;
    pngBytesRef.current = null;
    setSnapshot((prev) => {
      revokePreviewUrl(prev.previewUrl);
      return {
        ...INITIAL_SCREEN_CAPTURE_SNAPSHOT,
        operationId: operationRef.current,
        phase: 'idle',
      };
    });
  }, []);

  const getCapturePngBytes = useCallback((): Uint8Array | null => {
    return pngBytesRef.current;
  }, []);

  useEffect(() => {
    if (!authenticated) {
      clearCapture();
    }
  }, [authenticated, clearCapture]);

  const openSourcePicker = useCallback(async () => {
    if (!api?.screenCapture || !authenticated) {
      return;
    }
    const operationId = ++operationRef.current;
    setSnapshot((prev) => ({
      ...prev,
      phase: 'listing',
      sources: [],
      selectedSourceId: null,
      errorMessage: null,
      errorCode: null,
      operationId,
    }));

    try {
      const result = await api.screenCapture.listSources();
      if (disposedRef.current || operationRef.current !== operationId) {
        return;
      }

      if (!result.ok) {
        // Keep the picker open so the user can retry without re-opening.
        setSnapshot((prev) => ({
          ...prev,
          phase: 'selecting',
          sources: [],
          selectedSourceId: null,
          errorMessage: result.message ?? 'Unable to list capture sources.',
          errorCode: (result.code as ScreenCaptureErrorCode | undefined) ?? 'enumeration_failed',
          operationId,
        }));
        return;
      }

      setSnapshot((prev) => ({
        ...prev,
        phase: 'selecting',
        sources: result.sources,
        selectedSourceId: null,
        errorMessage: null,
        errorCode: null,
        operationId,
      }));
    } catch (error) {
      if (disposedRef.current || operationRef.current !== operationId) {
        return;
      }
      const raw = error instanceof Error ? error.message : '';
      // Stale main process (pre-M25 / pre-restart) rejects with missing handler or untrusted sender.
      const needsRestart = /untrusted|no handler registered/i.test(raw);
      const message = needsRestart
        ? 'Screen capture is unavailable in this running session. Fully quit the desktop app, start it again, then retry.'
        : 'Unable to list capture sources. Try again.';
      setSnapshot((prev) => ({
        ...prev,
        phase: 'selecting',
        sources: [],
        selectedSourceId: null,
        errorMessage: message,
        errorCode: 'enumeration_failed',
        operationId,
      }));
    }
  }, [api, authenticated]);

  const cancelSourcePicker = useCallback(() => {
    operationRef.current += 1;
    setSnapshot((prev) => ({
      ...prev,
      phase: prev.capture ? 'ready' : 'idle',
      sources: [],
      selectedSourceId: null,
      errorMessage: null,
      errorCode: null,
      operationId: operationRef.current,
    }));
  }, []);

  const selectSource = useCallback((sourceId: string) => {
    setSnapshot((prev) => {
      if (prev.phase !== 'selecting' && prev.phase !== 'listing') {
        return prev;
      }
      const exists = prev.sources.some((source) => source.id === sourceId);
      if (!exists) {
        return prev;
      }
      return {
        ...prev,
        selectedSourceId: sourceId,
        errorMessage: null,
        errorCode: null,
      };
    });
  }, []);

  const captureSelected = useCallback(async () => {
    if (!api?.screenCapture || !authenticated) {
      return;
    }
    const selectedSourceId = snapshotRef.current.selectedSourceId;
    if (!selectedSourceId) {
      setSnapshot((prev) => ({
        ...prev,
        errorMessage: 'Select a screen or window before capturing.',
        errorCode: 'invalid_selection',
      }));
      return;
    }

    const operationId = ++operationRef.current;
    setSnapshot((prev) => ({
      ...prev,
      phase: 'capturing',
      errorMessage: null,
      errorCode: null,
      operationId,
    }));

    try {
      const result = await api.screenCapture.capture({ sourceId: selectedSourceId });
      if (disposedRef.current || operationRef.current !== operationId) {
        return;
      }

      if (!result.ok || !result.image) {
        setSnapshot((prev) => ({
          ...prev,
          phase: prev.capture ? 'ready' : 'selecting',
          errorMessage: result.message ?? 'Unable to capture the selected source.',
          errorCode: (result.code as ScreenCaptureErrorCode | undefined) ?? 'capture_failed',
          operationId,
        }));
        return;
      }

      pngBytesRef.current = result.image.pngBytes;
      const previewUrl = toPreviewUrl(result.image.pngBytes);
      setSnapshot((prev) => {
        revokePreviewUrl(prev.previewUrl);
        return {
          phase: 'ready',
          sources: [],
          selectedSourceId: result.image!.sourceId,
          capture: toMeta(result.image!),
          previewUrl,
          errorMessage: null,
          errorCode: null,
          operationId,
        };
      });
    } catch {
      if (disposedRef.current || operationRef.current !== operationId) {
        return;
      }
      setSnapshot((prev) => ({
        ...prev,
        phase: prev.capture ? 'ready' : 'selecting',
        errorMessage: 'Unable to capture the selected source. Try again.',
        errorCode: 'capture_failed',
        operationId,
      }));
    }
  }, [api, authenticated]);

  const recapture = useCallback(async () => {
    if (!api?.screenCapture || !authenticated) {
      return;
    }
    const sourceId = snapshotRef.current.capture?.sourceId ?? snapshotRef.current.selectedSourceId;
    if (!sourceId) {
      await openSourcePicker();
      return;
    }

    const operationId = ++operationRef.current;
    setSnapshot((prev) => ({
      ...prev,
      phase: 'capturing',
      selectedSourceId: sourceId,
      errorMessage: null,
      errorCode: null,
      operationId,
    }));

    try {
      const result = await api.screenCapture.capture({ sourceId });
      if (disposedRef.current || operationRef.current !== operationId) {
        return;
      }

      if (!result.ok || !result.image) {
        // Keep prior capture when replacement fails.
        setSnapshot((prev) => ({
          ...prev,
          phase: prev.capture ? 'ready' : 'error',
          errorMessage: result.message ?? 'Unable to recapture. Choose a source again.',
          errorCode: (result.code as ScreenCaptureErrorCode | undefined) ?? 'capture_failed',
          operationId,
        }));
        if (result.code === 'source_unavailable') {
          await openSourcePicker();
        }
        return;
      }

      pngBytesRef.current = result.image.pngBytes;
      const previewUrl = toPreviewUrl(result.image.pngBytes);
      setSnapshot((prev) => {
        revokePreviewUrl(prev.previewUrl);
        return {
          phase: 'ready',
          sources: [],
          selectedSourceId: result.image!.sourceId,
          capture: toMeta(result.image!),
          previewUrl,
          errorMessage: null,
          errorCode: null,
          operationId,
        };
      });
    } catch {
      if (disposedRef.current || operationRef.current !== operationId) {
        return;
      }
      setSnapshot((prev) => ({
        ...prev,
        phase: prev.capture ? 'ready' : 'error',
        errorMessage: 'Unable to recapture. Try again.',
        errorCode: 'capture_failed',
        operationId,
      }));
    }
  }, [api, authenticated, openSourcePicker]);

  return {
    snapshot,
    openSourcePicker,
    cancelSourcePicker,
    selectSource,
    captureSelected,
    recapture,
    clearCapture,
    getCapturePngBytes,
  };
}
