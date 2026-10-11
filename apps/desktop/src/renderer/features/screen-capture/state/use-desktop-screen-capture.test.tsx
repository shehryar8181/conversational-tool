import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { DesktopAPI } from '../../../../shared/types/desktop-api.js';
import { useDesktopScreenCapture } from './use-desktop-screen-capture.js';

function createApi(overrides?: Partial<DesktopAPI['screenCapture']>): DesktopAPI {
  return {
    screenCapture: {
      listSources: vi.fn(async () => ({
        ok: true,
        sources: [
          {
            id: 'screen:0:0',
            kind: 'screen' as const,
            label: 'Display 1',
            thumbnailDataUrl: null,
          },
          {
            id: 'window:1:0',
            kind: 'window' as const,
            label: 'Editor',
            thumbnailDataUrl: null,
          },
        ],
      })),
      capture: vi.fn(async () => ({
        ok: true,
        image: {
          captureId: '11111111-1111-4111-8111-111111111111',
          sourceId: 'screen:0:0',
          sourceKind: 'screen' as const,
          sourceLabel: 'Display 1',
          width: 200,
          height: 100,
          capturedAt: '2026-10-11T12:00:00.000Z',
          mimeType: 'image/png' as const,
          byteLength: 4,
          pngBytes: new Uint8Array([1, 2, 3, 4]),
        },
      })),
      ...overrides,
    },
  } as unknown as DesktopAPI;
}

describe('useDesktopScreenCapture', () => {
  beforeEach(() => {
    vi.stubGlobal('URL', {
      createObjectURL: vi.fn(() => 'blob:preview-1'),
      revokeObjectURL: vi.fn(),
    });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('does not capture before a source is selected', async () => {
    const api = createApi();
    const { result } = renderHook(() => useDesktopScreenCapture({ api, authenticated: true }));

    await act(async () => {
      await result.current.captureSelected();
    });

    expect(api.screenCapture.capture).not.toHaveBeenCalled();
    expect(result.current.snapshot.errorCode).toBe('invalid_selection');
  });

  it('captures the selected source and stores transient preview state', async () => {
    const api = createApi();
    const { result } = renderHook(() => useDesktopScreenCapture({ api, authenticated: true }));

    await act(async () => {
      await result.current.openSourcePicker();
    });
    act(() => {
      result.current.selectSource('screen:0:0');
    });
    await act(async () => {
      await result.current.captureSelected();
    });

    expect(api.screenCapture.capture).toHaveBeenCalledWith({ sourceId: 'screen:0:0' });
    expect(result.current.snapshot.phase).toBe('ready');
    expect(result.current.snapshot.capture?.width).toBe(200);
    expect(result.current.snapshot.previewUrl).toBe('blob:preview-1');
  });

  it('ignores stale capture results after a newer operation', async () => {
    let resolveFirst!: (value: unknown) => void;
    const firstCapture = new Promise((resolve) => {
      resolveFirst = resolve;
    });
    const capture = vi.fn().mockImplementationOnce(() => firstCapture);
    const api = createApi({ capture });
    const { result } = renderHook(() => useDesktopScreenCapture({ api, authenticated: true }));

    await act(async () => {
      await result.current.openSourcePicker();
    });
    act(() => {
      result.current.selectSource('screen:0:0');
    });
    let firstPromise!: Promise<void>;
    act(() => {
      firstPromise = result.current.captureSelected();
    });
    act(() => {
      result.current.clearCapture();
    });
    resolveFirst({
      ok: true,
      image: {
        captureId: '11111111-1111-4111-8111-111111111111',
        sourceId: 'screen:0:0',
        sourceKind: 'screen',
        sourceLabel: 'Display 1',
        width: 200,
        height: 100,
        capturedAt: '2026-10-11T12:00:00.000Z',
        mimeType: 'image/png',
        byteLength: 4,
        pngBytes: new Uint8Array([1, 2, 3, 4]),
      },
    });
    await act(async () => {
      await firstPromise;
    });

    await waitFor(() => {
      expect(result.current.snapshot.capture).toBeNull();
      expect(result.current.snapshot.previewUrl).toBeNull();
    });
  });

  it('canceling the picker leaves an existing capture unchanged', async () => {
    const api = createApi();
    const { result } = renderHook(() => useDesktopScreenCapture({ api, authenticated: true }));

    await act(async () => {
      await result.current.openSourcePicker();
    });
    act(() => {
      result.current.selectSource('screen:0:0');
    });
    await act(async () => {
      await result.current.captureSelected();
    });
    const captureId = result.current.snapshot.capture?.captureId;

    await act(async () => {
      await result.current.openSourcePicker();
    });
    act(() => {
      result.current.cancelSourcePicker();
    });

    expect(result.current.snapshot.phase).toBe('ready');
    expect(result.current.snapshot.capture?.captureId).toBe(captureId);
  });

  it('clearing removes preview and revokes the object URL', async () => {
    const revoke = vi.fn();
    vi.stubGlobal('URL', {
      createObjectURL: vi.fn(() => 'blob:preview-clear'),
      revokeObjectURL: revoke,
    });
    const api = createApi();
    const { result } = renderHook(() => useDesktopScreenCapture({ api, authenticated: true }));

    await act(async () => {
      await result.current.openSourcePicker();
    });
    act(() => {
      result.current.selectSource('screen:0:0');
    });
    await act(async () => {
      await result.current.captureSelected();
    });
    act(() => {
      result.current.clearCapture();
    });

    expect(result.current.snapshot.capture).toBeNull();
    expect(result.current.snapshot.previewUrl).toBeNull();
    expect(revoke).toHaveBeenCalledWith('blob:preview-clear');
  });

  it('does not call assistance APIs during capture', async () => {
    const request = vi.fn();
    const api = {
      ...createApi(),
      assistance: { request },
    } as unknown as DesktopAPI;
    const { result } = renderHook(() => useDesktopScreenCapture({ api, authenticated: true }));

    await act(async () => {
      await result.current.openSourcePicker();
    });
    act(() => {
      result.current.selectSource('screen:0:0');
    });
    await act(async () => {
      await result.current.captureSelected();
    });

    expect(request).not.toHaveBeenCalled();
  });

  it('surfaces IPC enumeration failures without staying on listing forever', async () => {
    const api = createApi({
      listSources: vi.fn(async () => {
        throw new Error('Desktop operation failed');
      }),
    });
    const { result } = renderHook(() => useDesktopScreenCapture({ api, authenticated: true }));

    await act(async () => {
      await result.current.openSourcePicker();
    });

    expect(result.current.snapshot.phase).toBe('selecting');
    expect(result.current.snapshot.errorCode).toBe('enumeration_failed');
    expect(result.current.snapshot.errorMessage).toMatch(/try again/i);
  });

  it('maps untrusted IPC rejections to a restart guidance message', async () => {
    const api = createApi({
      listSources: vi.fn(async () => {
        throw new Error(
          "Error invoking remote method 'desktop:screen-capture:list-sources': Error: Untrusted IPC sender",
        );
      }),
    });
    const { result } = renderHook(() => useDesktopScreenCapture({ api, authenticated: true }));

    await act(async () => {
      await result.current.openSourcePicker();
    });

    expect(result.current.snapshot.phase).toBe('selecting');
    expect(result.current.snapshot.errorMessage).toMatch(/fully quit the desktop app/i);
  });

  it('maps missing IPC handler rejections to a restart guidance message', async () => {
    const api = createApi({
      listSources: vi.fn(async () => {
        throw new Error("No handler registered for 'desktop:screen-capture:list-sources'");
      }),
    });
    const { result } = renderHook(() => useDesktopScreenCapture({ api, authenticated: true }));

    await act(async () => {
      await result.current.openSourcePicker();
    });

    expect(result.current.snapshot.errorMessage).toMatch(/fully quit the desktop app/i);
  });

  it('keeps the picker open for empty source results so retry works', async () => {
    const listSources = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        sources: [],
        code: 'no_sources',
        message: 'No screens or windows are available to capture.',
      })
      .mockResolvedValueOnce({
        ok: true,
        sources: [
          {
            id: 'screen:0:0',
            kind: 'screen',
            label: 'Display 1',
            thumbnailDataUrl: null,
          },
        ],
      });
    const api = createApi({ listSources });
    const { result } = renderHook(() => useDesktopScreenCapture({ api, authenticated: true }));

    await act(async () => {
      await result.current.openSourcePicker();
    });
    expect(result.current.snapshot.phase).toBe('selecting');
    expect(result.current.snapshot.errorCode).toBe('no_sources');

    await act(async () => {
      await result.current.openSourcePicker();
    });
    expect(result.current.snapshot.sources).toHaveLength(1);
    expect(result.current.snapshot.errorMessage).toBeNull();
  });
});
