import { useCallback, useEffect, useRef, useState } from 'react';

import type {
  DesktopAuthResult,
  DesktopAuthSnapshot,
  DesktopExternalAuthPath,
  DesktopSignInRequest,
} from '../../../../shared/types/auth-types.js';
import { getDesktopApi } from '../../../hooks/use-desktop-api.js';

const INITIAL_SNAPSHOT: DesktopAuthSnapshot = {
  phase: 'initializing',
  user: null,
  errorMessage: null,
};

export function useDesktopAuth() {
  const [snapshot, setSnapshot] = useState<DesktopAuthSnapshot>(INITIAL_SNAPSHOT);
  const requestSerial = useRef(0);

  useEffect(() => {
    const api = getDesktopApi();
    if (!api) {
      setSnapshot({
        phase: 'error',
        user: null,
        errorMessage: 'Desktop API is unavailable in this environment.',
      });
      return;
    }

    let cancelled = false;
    const unsubscribe = api.auth.onAuthStateChanged((next) => {
      if (!cancelled) {
        setSnapshot(next);
      }
    });

    void (async () => {
      const serial = ++requestSerial.current;
      try {
        const result = await api.auth.getSnapshot();
        if (cancelled || serial !== requestSerial.current) {
          return;
        }
        setSnapshot(result.snapshot);
      } catch {
        if (cancelled || serial !== requestSerial.current) {
          return;
        }
        setSnapshot({
          phase: 'error',
          user: null,
          errorMessage: 'Unable to determine authentication status.',
        });
      }
    })();

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const signIn = useCallback(async (request: DesktopSignInRequest): Promise<DesktopAuthResult> => {
    const api = getDesktopApi();
    if (!api) {
      const failure: DesktopAuthResult = {
        ok: false,
        errorCode: 'UNEXPECTED',
        snapshot: {
          phase: 'error',
          user: null,
          errorMessage: 'Desktop API is unavailable in this environment.',
        },
      };
      setSnapshot(failure.snapshot);
      return failure;
    }

    const serial = ++requestSerial.current;
    setSnapshot((current) => ({
      ...current,
      phase: 'authenticating',
      errorMessage: null,
    }));

    try {
      const result = await api.auth.signIn(request);
      if (serial !== requestSerial.current) {
        return result;
      }
      setSnapshot(result.snapshot);
      return result;
    } catch {
      const failure: DesktopAuthResult = {
        ok: false,
        errorCode: 'NETWORK',
        snapshot: {
          phase: 'signed-out',
          user: null,
          errorMessage: 'Unable to reach the authentication service.',
        },
      };
      if (serial === requestSerial.current) {
        setSnapshot(failure.snapshot);
      }
      return failure;
    }
  }, []);

  const signOut = useCallback(async (): Promise<DesktopAuthResult> => {
    const api = getDesktopApi();
    if (!api) {
      const failure: DesktopAuthResult = {
        ok: false,
        errorCode: 'UNEXPECTED',
        snapshot: {
          phase: 'signed-out',
          user: null,
          errorMessage: 'Desktop API is unavailable in this environment.',
        },
      };
      setSnapshot(failure.snapshot);
      return failure;
    }

    const serial = ++requestSerial.current;
    setSnapshot((current) => ({
      ...current,
      phase: 'signing-out',
      errorMessage: null,
    }));

    try {
      const result = await api.auth.signOut();
      if (serial !== requestSerial.current) {
        return result;
      }
      setSnapshot(result.snapshot);
      return result;
    } catch {
      const failure: DesktopAuthResult = {
        ok: false,
        errorCode: 'NETWORK',
        snapshot: {
          phase: 'signed-out',
          user: null,
          errorMessage: 'Signed out locally, but the server could not confirm session revocation.',
        },
      };
      if (serial === requestSerial.current) {
        setSnapshot(failure.snapshot);
      }
      return failure;
    }
  }, []);

  const openExternalPath = useCallback(async (path: DesktopExternalAuthPath) => {
    const api = getDesktopApi();
    if (!api) {
      return { ok: false as const, message: 'Desktop API is unavailable in this environment.' };
    }
    return api.auth.openExternalPath(path);
  }, []);

  const retryInitialization = useCallback(async () => {
    const api = getDesktopApi();
    if (!api) {
      return;
    }
    const serial = ++requestSerial.current;
    setSnapshot({
      phase: 'initializing',
      user: null,
      errorMessage: null,
    });
    const result = await api.auth.getSnapshot();
    if (serial !== requestSerial.current) {
      return;
    }
    setSnapshot(result.snapshot);
  }, []);

  return {
    snapshot,
    signIn,
    signOut,
    openExternalPath,
    retryInitialization,
  };
}
