import { useCallback, useEffect, useState } from 'react';

import type { WindowStateSnapshot } from '../../../../shared/types/window-types.js';
import { getDesktopApi } from '../../../hooks/use-desktop-api.js';
import type { AssistantShellState } from '../types/shell-state.js';

const initialState: AssistantShellState = {
  phase: 'INITIALIZING',
  applicationInfo: null,
  windowState: null,
  errorMessage: null,
};

function toSafeErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return 'A window operation failed.';
}

export function useAssistantShell() {
  const [state, setState] = useState<AssistantShellState>(initialState);

  useEffect(() => {
    const api = getDesktopApi();
    if (!api) {
      setState({
        phase: 'ERROR',
        applicationInfo: null,
        windowState: null,
        errorMessage: 'Desktop API is unavailable in this environment.',
      });
      return;
    }

    let cancelled = false;

    const bootstrap = async () => {
      try {
        const [applicationInfo, windowState] = await Promise.all([
          api.getApplicationInfo(),
          api.windowControls.getState(),
        ]);
        if (cancelled) {
          return;
        }
        setState({
          phase: 'READY',
          applicationInfo,
          windowState,
          errorMessage: null,
        });
      } catch (error) {
        if (cancelled) {
          return;
        }
        setState({
          phase: 'ERROR',
          applicationInfo: null,
          windowState: null,
          errorMessage: toSafeErrorMessage(error),
        });
      }
    };

    const unsubscribe = api.windowControls.onStateChanged((windowState: WindowStateSnapshot) => {
      setState((current) => ({
        ...current,
        windowState,
        phase: current.phase === 'INITIALIZING' ? 'READY' : current.phase,
        errorMessage: current.phase === 'ERROR' ? current.errorMessage : null,
      }));
    });

    void bootstrap();

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const runWindowOperation = useCallback(async (operation: () => Promise<unknown>) => {
    setState((current) => ({
      ...current,
      phase: 'WINDOW_OPERATION_PENDING',
      errorMessage: null,
    }));

    try {
      await operation();
      const api = getDesktopApi();
      const windowState = api ? await api.windowControls.getState() : null;
      setState((current) => ({
        ...current,
        phase: 'READY',
        windowState: windowState ?? current.windowState,
        errorMessage: null,
      }));
    } catch (error) {
      setState((current) => ({
        ...current,
        phase: 'READY',
        errorMessage: toSafeErrorMessage(error),
      }));
    }
  }, []);

  const minimize = useCallback(async () => {
    const api = getDesktopApi();
    if (!api) {
      return;
    }
    await runWindowOperation(() => api.windowControls.minimize());
  }, [runWindowOperation]);

  const close = useCallback(async () => {
    const api = getDesktopApi();
    if (!api) {
      return;
    }
    await runWindowOperation(() => api.windowControls.close());
  }, [runWindowOperation]);

  const toggleAlwaysOnTop = useCallback(async () => {
    const api = getDesktopApi();
    if (!api || !state.windowState) {
      return;
    }
    const next = !state.windowState.isAlwaysOnTop;
    await runWindowOperation(() => api.windowControls.setAlwaysOnTop(next));
  }, [runWindowOperation, state.windowState]);

  return {
    state,
    minimize,
    close,
    toggleAlwaysOnTop,
  };
}
