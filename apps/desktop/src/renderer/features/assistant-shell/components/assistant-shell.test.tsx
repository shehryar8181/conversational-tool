import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { DesktopAPI } from '../../../../shared/types/desktop-api.js';
import { AssistantShell } from './assistant-shell.js';

function createMockApi(overrides?: {
  windowControls?: Partial<DesktopAPI['windowControls']>;
  auth?: Partial<DesktopAPI['auth']>;
  realtime?: Partial<DesktopAPI['realtime']>;
  transcription?: Partial<DesktopAPI['transcription']>;
  assistance?: Partial<DesktopAPI['assistance']>;
  audioSources?: Partial<DesktopAPI['audioSources']>;
  professionalProfile?: Partial<DesktopAPI['professionalProfile']>;
  conversationHistory?: Partial<DesktopAPI['conversationHistory']>;
  screenCapture?: Partial<DesktopAPI['screenCapture']>;
  screenChange?: Partial<DesktopAPI['screenChange']>;
  screenVision?: Partial<DesktopAPI['screenVision']>;
  languageBarrier?: Partial<DesktopAPI['languageBarrier']>;
  updater?: Partial<DesktopAPI['updater']>;
}): DesktopAPI {
  const windowState = {
    isVisible: true,
    isMinimized: false,
    isMaximized: false,
    isAlwaysOnTop: true,
    width: 420,
    height: 560,
  };

  return {
    getApplicationInfo: vi.fn(async () => ({
      productName: 'Cue',
      version: '0.0.0',
      environment: 'development' as const,
    })),
    windowControls: {
      minimize: vi.fn(async () => undefined),
      close: vi.fn(async () => undefined),
      setAlwaysOnTop: vi.fn(async (enabled: boolean) => ({
        ...windowState,
        isAlwaysOnTop: enabled,
      })),
      getState: vi.fn(async () => windowState),
      onStateChanged: vi.fn(() => () => undefined),
      ...overrides?.windowControls,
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
      ...overrides?.auth,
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
      ...overrides?.realtime,
    },
    transcription: {
      setMicrophoneAllowed: vi.fn(async (allowed: boolean) => ({ ok: true, allowed })),
      start: vi.fn(async () => ({ ok: true })),
      sendAudioChunk: vi.fn(async () => ({ ok: true })),
      stop: vi.fn(async () => ({ ok: true })),
      onProtocolMessage: vi.fn(() => () => undefined),
      ...overrides?.transcription,
    },
    assistance: {
      configure: vi.fn(async () => ({ ok: true })),
      request: vi.fn(async () => ({ ok: true })),
      copyText: vi.fn(async () => ({ ok: true })),
      onProtocolMessage: vi.fn(() => () => undefined),
      ...overrides?.assistance,
    },
    audioSources: {
      listApplicationSources: vi.fn(async () => ({
        ok: true,
        sources: [],
        systemAudioSupported: true,
      })),
      setLoopbackCaptureAllowed: vi.fn(async (allowed: boolean) => ({ ok: true, allowed })),
      ...overrides?.audioSources,
    },
    professionalProfile: {
      get: vi.fn(async () => ({
        ok: true as const,
        profile: null,
        personalizationEnabled: false,
      })),
      save: vi.fn(async () => ({
        ok: false as const,
        message: 'not implemented in mock',
      })),
      setPersonalization: vi.fn(async () => ({
        ok: false as const,
        message: 'not implemented in mock',
      })),
      delete: vi.fn(async () => ({ ok: true as const, deleted: false })),
      ...overrides?.professionalProfile,
    },
    resumeImport: {
      upload: vi.fn(async () => ({ ok: false as const, message: 'not implemented in mock' })),
      getPending: vi.fn(async () => ({ ok: true as const, import: null })),
      analyze: vi.fn(async () => ({ ok: false as const, message: 'not implemented in mock' })),
      updateDraft: vi.fn(async () => ({ ok: false as const, message: 'not implemented in mock' })),
      confirm: vi.fn(async () => ({ ok: false as const, message: 'not implemented in mock' })),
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
      get: vi.fn(async () => ({ ok: false as const, message: 'not implemented in mock' })),
      ensureSession: vi.fn(async () => ({ ok: true as const })),
      endSession: vi.fn(async () => ({ ok: true as const })),
      recordTurn: vi.fn(async () => ({ ok: true as const, created: true })),
      delete: vi.fn(async () => ({ ok: true as const, deleted: true })),
      ...overrides?.conversationHistory,
    },
    screenCapture: {
      listSources: vi.fn(async () => ({ ok: true, sources: [] })),
      capture: vi.fn(async () => ({
        ok: false,
        message: 'not implemented in mock',
        code: 'capture_failed' as const,
      })),
      ...overrides?.screenCapture,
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
        message: 'not implemented in mock',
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
      ...overrides?.screenChange,
    },
    screenVision: {
      understand: vi.fn(async () => ({
        ok: false,
        message: 'not implemented in mock',
        code: 'failed' as const,
      })),
      ...overrides?.screenVision,
    },
    languageBarrier: {
      translate: vi.fn(async () => ({
        ok: false,
        message: 'not implemented in mock',
        code: 'failed' as const,
      })),
      suggestReply: vi.fn(async () => ({
        ok: false,
        message: 'not implemented in mock',
        code: 'failed' as const,
      })),
      ...overrides?.languageBarrier,
    },
    updater: {
      getSnapshot: vi.fn(async () => ({
        phase: 'disabled' as const,
        currentVersion: '0.0.0',
        availableVersion: null,
        releaseNotes: null,
        progress: null,
        errorCode: 'UPDATES_DISABLED' as const,
        errorMessage: 'Automatic updates are disabled in this build configuration.',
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
          errorMessage: 'Automatic updates are disabled in this build configuration.',
          canInstall: false,
          updatesConfigured: false,
          channel: 'stable' as const,
        },
        message: 'Updates are not available.',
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
          errorMessage: 'Automatic updates are disabled in this build configuration.',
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
          errorMessage: 'Automatic updates are disabled in this build configuration.',
          canInstall: false,
          updatesConfigured: false,
          channel: 'stable' as const,
        },
      })),
      onStateChanged: vi.fn(() => () => undefined),
      ...overrides?.updater,
    },
    productAnalytics: {
      getConsent: vi.fn(async () => ({ ok: true as const, enabled: false })),
      setConsent: vi.fn(async () => ({ ok: true as const, enabled: false })),
      track: vi.fn(async () => ({ ok: true })),
    },
  };
}

describe('AssistantShell', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
    Reflect.deleteProperty(window, 'desktopAPI');
  });

  it('shows session initialization then the signed-out experience', async () => {
    window.desktopAPI = createMockApi();

    render(<AssistantShell />);

    expect(await screen.findAllByText('Cue')).not.toHaveLength(0);
    expect(await screen.findByLabelText(/^email/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^sign in$/i })).toBeInTheDocument();
    expect(screen.queryByText(/not available yet/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/listening…/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/generated answer/i)).not.toBeInTheDocument();
    expect(screen.getByLabelText(/disable always on top/i)).toBeInTheDocument();
  });

  it('renders profile and settings header controls after session restoration', async () => {
    const user = userEvent.setup();
    window.desktopAPI = createMockApi({
      auth: {
        getSnapshot: vi.fn(async () => ({
          ok: true,
          snapshot: {
            phase: 'authenticated' as const,
            user: {
              id: '550e8400-e29b-41d4-a716-446655440000',
              email: 'ada@example.com',
              displayName: 'Ada Lovelace',
              emailVerified: true,
            },
            errorMessage: null,
          },
        })),
      },
    });

    render(<AssistantShell />);

    expect(await screen.findByRole('button', { name: /^profile$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^settings$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /start listening/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/^transcription$/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^ai answer$/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/automatic answers/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^profile$/i }));
    expect(await screen.findByText('Ada Lovelace')).toBeInTheDocument();
    expect(screen.getByText('ada@example.com')).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /professional profile/i })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /^sign out$/i })).toBeInTheDocument();

    await user.click(screen.getByRole('menuitem', { name: /professional profile/i }));
    expect(
      await screen.findByRole('heading', { name: /professional profile/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/no professional profile yet/i)).toBeInTheDocument();
  });

  it('invokes approved preload window controls', async () => {
    const user = userEvent.setup();
    const api = createMockApi();
    window.desktopAPI = api;

    render(<AssistantShell />);
    await screen.findByLabelText(/^email/i);

    await user.click(screen.getByLabelText(/minimize window/i));
    await waitFor(() => expect(api.windowControls.minimize).toHaveBeenCalledTimes(1));

    await user.click(screen.getByLabelText(/disable always on top/i));
    await waitFor(() => expect(api.windowControls.setAlwaysOnTop).toHaveBeenCalledWith(false));
  });

  it('surfaces safe errors when a window operation fails', async () => {
    const user = userEvent.setup();
    const api = createMockApi({
      windowControls: {
        minimize: vi.fn(async () => {
          throw new Error('Window operation failed');
        }),
      },
    });
    window.desktopAPI = api;

    render(<AssistantShell />);
    await screen.findByLabelText(/^email/i);

    await user.click(screen.getByLabelText(/minimize window/i));
    expect(await screen.findByRole('alert')).toHaveTextContent('Window operation failed');
  });

  it('switches between Assistant and Settings via the header Settings icon', async () => {
    const user = userEvent.setup();
    window.desktopAPI = createMockApi({
      auth: {
        getSnapshot: vi.fn(async () => ({
          ok: true,
          snapshot: {
            phase: 'authenticated' as const,
            user: {
              id: '550e8400-e29b-41d4-a716-446655440000',
              email: 'ada@example.com',
              displayName: 'Ada Lovelace',
              emailVerified: true,
            },
            errorMessage: null,
          },
        })),
      },
    });

    render(<AssistantShell />);
    expect(await screen.findByRole('button', { name: /start listening/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^settings$/i }));
    expect(await screen.findByText(/audio input/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/automatic answers/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /start listening/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^settings$/i }));
    expect(await screen.findByRole('button', { name: /start listening/i })).toBeInTheDocument();
    expect(screen.queryByLabelText(/automatic answers/i)).not.toBeInTheDocument();
  });
});
