import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { DesktopAPI } from '../../../../shared/types/desktop-api.js';
import { useDesktopAuth } from './use-desktop-auth.js';

function createAuthApi(overrides?: Partial<DesktopAPI['auth']>): DesktopAPI {
  return {
    getApplicationInfo: vi.fn(async () => ({
      productName: 'Cue',
      version: '0.0.0',
      environment: 'development' as const,
    })),
    windowControls: {
      minimize: vi.fn(async () => undefined),
      close: vi.fn(async () => undefined),
      setAlwaysOnTop: vi.fn(async () => ({
        isVisible: true,
        isMinimized: false,
        isMaximized: false,
        isAlwaysOnTop: true,
        width: 420,
        height: 560,
      })),
      getState: vi.fn(async () => ({
        isVisible: true,
        isMinimized: false,
        isMaximized: false,
        isAlwaysOnTop: true,
        width: 420,
        height: 560,
      })),
      onStateChanged: vi.fn(() => () => undefined),
    },
    auth: {
      getSnapshot: vi.fn(async () => ({
        ok: true,
        snapshot: {
          phase: 'signed-out' as const,
          user: null,
          errorMessage: null,
        },
      })),
      signIn: vi.fn(),
      signOut: vi.fn(),
      openExternalPath: vi.fn(async () => ({ ok: true })),
      onAuthStateChanged: vi.fn(() => () => undefined),
      ...overrides,
    },
    realtime: {
      getSnapshot: vi.fn(async () => ({
        phase: 'idle' as const,
        connectionId: null,
        protocolVersion: null,
        errorCode: null,
        errorMessage: null,
        lastReadyAt: null,
      })),
      start: vi.fn(),
      stop: vi.fn(),
      onStateChanged: vi.fn(() => () => undefined),
    },
    transcription: {
      setMicrophoneAllowed: vi.fn(async (allowed: boolean) => ({ ok: true, allowed })),
      start: vi.fn(async () => ({ ok: true })),
      sendAudioChunk: vi.fn(async () => ({ ok: true })),
      stop: vi.fn(async () => ({ ok: true })),
      onProtocolMessage: vi.fn(() => () => undefined),
    },
    assistance: {
      configure: vi.fn(async () => ({ ok: true })),
      request: vi.fn(async () => ({ ok: true })),
      copyText: vi.fn(async () => ({ ok: true })),
      onProtocolMessage: vi.fn(() => () => undefined),
    },
    audioSources: {
      listApplicationSources: vi.fn(async () => ({
        ok: true,
        sources: [],
        systemAudioSupported: true,
      })),
      setLoopbackCaptureAllowed: vi.fn(async (allowed: boolean) => ({ ok: true, allowed })),
    },
    professionalProfile: {
      get: vi.fn(async () => ({
        ok: true as const,
        profile: null,
        personalizationEnabled: false,
      })),
      save: vi.fn(async () => ({ ok: false as const, message: 'unused' })),
      setPersonalization: vi.fn(async () => ({ ok: false as const, message: 'unused' })),
      delete: vi.fn(async () => ({ ok: true as const, deleted: false })),
    },
    resumeImport: {
      upload: vi.fn(async () => ({ ok: false as const, message: 'unused' })),
      getPending: vi.fn(async () => ({ ok: true as const, import: null })),
      analyze: vi.fn(async () => ({ ok: false as const, message: 'unused' })),
      updateDraft: vi.fn(async () => ({ ok: false as const, message: 'unused' })),
      confirm: vi.fn(async () => ({ ok: false as const, message: 'unused' })),
      discard: vi.fn(async () => ({ ok: true as const, discarded: false })),
    },
    conversationHistory: {
      list: vi.fn(async () => ({
        ok: true as const,
        sessions: [],
        page: 1,
        pageSize: 20,
        total: 0,
      })),
      get: vi.fn(async () => ({ ok: false as const, message: 'unused' })),
      ensureSession: vi.fn(async () => ({ ok: true as const })),
      endSession: vi.fn(async () => ({ ok: true as const })),
      recordTurn: vi.fn(async () => ({ ok: true as const, created: true })),
      delete: vi.fn(async () => ({ ok: true as const, deleted: true })),
    },
    screenCapture: {
      listSources: vi.fn(async () => ({ ok: true, sources: [] })),
      capture: vi.fn(async () => ({
        ok: false,
        message: 'unused',
        code: 'capture_failed' as const,
      })),
    },
    screenChange: {
      start: vi.fn(async () => ({
        ok: false,
        snapshot: {
          phase: 'stopped' as const,
          monitoring: false,
          sourceId: null,
          sourceLabel: null,
          sourceKind: null,
          lastChange: null,
          errorMessage: null,
          errorCode: null,
          sessionId: 0,
        },
        message: 'unused',
      })),
      stop: vi.fn(async () => ({
        ok: true,
        snapshot: {
          phase: 'stopped' as const,
          monitoring: false,
          sourceId: null,
          sourceLabel: null,
          sourceKind: null,
          lastChange: null,
          errorMessage: null,
          errorCode: null,
          sessionId: 0,
        },
      })),
      getSnapshot: vi.fn(async () => ({
        ok: true,
        snapshot: {
          phase: 'stopped' as const,
          monitoring: false,
          sourceId: null,
          sourceLabel: null,
          sourceKind: null,
          lastChange: null,
          errorMessage: null,
          errorCode: null,
          sessionId: 0,
        },
      })),
      onStateChanged: vi.fn(() => () => undefined),
    },
    screenVision: {
      understand: vi.fn(async () => ({
        ok: false,
        message: 'unused',
        code: 'failed' as const,
      })),
    },
    languageBarrier: {
      translate: vi.fn(async () => ({
        ok: false,
        message: 'unused',
        code: 'failed' as const,
      })),
      suggestReply: vi.fn(async () => ({
        ok: false,
        message: 'unused',
        code: 'failed' as const,
      })),
    },
    updater: {
      getSnapshot: vi.fn(async () => ({
        phase: 'disabled' as const,
        currentVersion: '0.0.0',
        availableVersion: null,
        releaseNotes: null,
        progress: null,
        errorCode: 'UPDATES_DISABLED' as const,
        errorMessage: 'disabled',
        canInstall: false,
        updatesConfigured: false,
        channel: 'stable' as const,
      })),
      check: vi.fn(async () => ({
        ok: false,
        snapshot: {
          phase: 'disabled' as const,
          currentVersion: '0.0.0',
          availableVersion: null,
          releaseNotes: null,
          progress: null,
          errorCode: 'UPDATES_DISABLED' as const,
          errorMessage: 'disabled',
          canInstall: false,
          updatesConfigured: false,
          channel: 'stable' as const,
        },
      })),
      download: vi.fn(async () => ({
        ok: false,
        snapshot: {
          phase: 'disabled' as const,
          currentVersion: '0.0.0',
          availableVersion: null,
          releaseNotes: null,
          progress: null,
          errorCode: 'UPDATES_DISABLED' as const,
          errorMessage: 'disabled',
          canInstall: false,
          updatesConfigured: false,
          channel: 'stable' as const,
        },
      })),
      install: vi.fn(async () => ({
        ok: false,
        snapshot: {
          phase: 'disabled' as const,
          currentVersion: '0.0.0',
          availableVersion: null,
          releaseNotes: null,
          progress: null,
          errorCode: 'UPDATES_DISABLED' as const,
          errorMessage: 'disabled',
          canInstall: false,
          updatesConfigured: false,
          channel: 'stable' as const,
        },
      })),
      onStateChanged: vi.fn(() => () => undefined),
    },
    productAnalytics: {
      getConsent: vi.fn(async () => ({ ok: true as const, enabled: false })),
      setConsent: vi.fn(async () => ({ ok: true as const, enabled: false })),
      track: vi.fn(async () => ({ ok: true })),
    },
  };
}

describe('useDesktopAuth', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
    Reflect.deleteProperty(window, 'desktopAPI');
  });

  it('restores a confirmed session on launch', async () => {
    const user = {
      id: '550e8400-e29b-41d4-a716-446655440000',
      email: 'ada@example.com',
      displayName: 'Ada',
      emailVerified: true,
    };
    window.desktopAPI = createAuthApi({
      getSnapshot: vi.fn(async () => ({
        ok: true,
        snapshot: { phase: 'authenticated' as const, user, errorMessage: null },
      })),
    });

    const { result } = renderHook(() => useDesktopAuth());
    expect(result.current.snapshot.phase).toBe('initializing');

    await waitFor(() => expect(result.current.snapshot.phase).toBe('authenticated'));
    expect(result.current.snapshot.user?.email).toBe('ada@example.com');
  });

  it('keeps temporary API outages in the error phase instead of signed-out', async () => {
    window.desktopAPI = createAuthApi({
      getSnapshot: vi.fn(async () => ({
        ok: false,
        errorCode: 'NETWORK' as const,
        snapshot: {
          phase: 'error' as const,
          user: null,
          errorMessage: 'Unable to reach the authentication service.',
        },
      })),
    });

    const { result } = renderHook(() => useDesktopAuth());
    await waitFor(() => expect(result.current.snapshot.phase).toBe('error'));
    expect(result.current.snapshot.phase).not.toBe('signed-out');
  });

  it('protects against duplicate submissions and stale responses', async () => {
    let resolveFirst: ((value: unknown) => void) | undefined;
    const first = new Promise((resolve) => {
      resolveFirst = resolve;
    });

    const signIn = vi
      .fn()
      .mockImplementationOnce(() => first)
      .mockImplementationOnce(async () => ({
        ok: true,
        snapshot: {
          phase: 'authenticated' as const,
          user: {
            id: '550e8400-e29b-41d4-a716-446655440000',
            email: 'second@example.com',
            displayName: null,
            emailVerified: true,
          },
          errorMessage: null,
        },
      }));

    window.desktopAPI = createAuthApi({ signIn });

    const { result } = renderHook(() => useDesktopAuth());
    await waitFor(() => expect(result.current.snapshot.phase).toBe('signed-out'));

    let firstResultPromise: Promise<unknown> | undefined;
    await act(async () => {
      firstResultPromise = result.current.signIn({
        email: 'first@example.com',
        password: 'correct-horse-battery',
      });
    });
    expect(result.current.snapshot.phase).toBe('authenticating');

    await act(async () => {
      await result.current.signIn({
        email: 'second@example.com',
        password: 'correct-horse-battery',
      });
    });
    expect(result.current.snapshot.user?.email).toBe('second@example.com');

    await act(async () => {
      resolveFirst?.({
        ok: true,
        snapshot: {
          phase: 'authenticated',
          user: {
            id: '550e8400-e29b-41d4-a716-446655440000',
            email: 'first@example.com',
            displayName: null,
            emailVerified: true,
          },
          errorMessage: null,
        },
      });
      await firstResultPromise;
    });

    expect(result.current.snapshot.user?.email).toBe('second@example.com');
  });

  it('clears authenticated state after sign-out', async () => {
    const user = {
      id: '550e8400-e29b-41d4-a716-446655440000',
      email: 'ada@example.com',
      displayName: 'Ada',
      emailVerified: true,
    };
    window.desktopAPI = createAuthApi({
      getSnapshot: vi.fn(async () => ({
        ok: true,
        snapshot: { phase: 'authenticated' as const, user, errorMessage: null },
      })),
      signOut: vi.fn(async () => ({
        ok: true,
        snapshot: { phase: 'signed-out' as const, user: null, errorMessage: null },
      })),
    });

    const { result } = renderHook(() => useDesktopAuth());
    await waitFor(() => expect(result.current.snapshot.phase).toBe('authenticated'));

    await act(async () => {
      await result.current.signOut();
    });

    expect(result.current.snapshot).toEqual({
      phase: 'signed-out',
      user: null,
      errorMessage: null,
    });
  });

  it('still clears local authenticated UI when remote sign-out fails', async () => {
    const user = {
      id: '550e8400-e29b-41d4-a716-446655440000',
      email: 'ada@example.com',
      displayName: 'Ada',
      emailVerified: true,
    };
    window.desktopAPI = createAuthApi({
      getSnapshot: vi.fn(async () => ({
        ok: true,
        snapshot: { phase: 'authenticated' as const, user, errorMessage: null },
      })),
      signOut: vi.fn(async () => ({
        ok: false,
        errorCode: 'NETWORK' as const,
        snapshot: {
          phase: 'signed-out' as const,
          user: null,
          errorMessage: 'Signed out locally, but the server could not confirm session revocation.',
        },
      })),
    });

    const { result } = renderHook(() => useDesktopAuth());
    await waitFor(() => expect(result.current.snapshot.phase).toBe('authenticated'));

    await act(async () => {
      await result.current.signOut();
    });

    expect(result.current.snapshot.phase).toBe('signed-out');
    expect(result.current.snapshot.user).toBeNull();
    expect(result.current.snapshot.errorMessage).toMatch(/could not confirm/i);
  });
});
