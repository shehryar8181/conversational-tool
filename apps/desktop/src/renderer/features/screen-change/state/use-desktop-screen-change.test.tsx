import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { DesktopAPI } from '../../../../shared/types/desktop-api.js';
import { INITIAL_SCREEN_CHANGE_SNAPSHOT } from '../../../../shared/types/screen-change-types.js';
import { useDesktopScreenChange } from './use-desktop-screen-change.js';

function createApi(overrides?: Partial<DesktopAPI['screenChange']>): DesktopAPI {
  return {
    screenChange: {
      start: vi.fn(async () => ({
        ok: true,
        snapshot: {
          ...INITIAL_SCREEN_CHANGE_SNAPSHOT,
          phase: 'monitoring' as const,
          monitoring: true,
          sourceId: 'screen:0:0',
          sourceLabel: 'Display 1',
          sourceKind: 'screen' as const,
          sessionId: 1,
        },
      })),
      stop: vi.fn(async () => ({
        ok: true,
        snapshot: { ...INITIAL_SCREEN_CHANGE_SNAPSHOT },
      })),
      getSnapshot: vi.fn(async () => ({
        ok: true,
        snapshot: { ...INITIAL_SCREEN_CHANGE_SNAPSHOT },
      })),
      onStateChanged: vi.fn(() => () => undefined),
      ...overrides,
    },
  } as unknown as DesktopAPI;
}

describe('useDesktopScreenChange', () => {
  it('defaults to stopped and cannot start without a source', async () => {
    const api = createApi();
    const { result } = renderHook(() =>
      useDesktopScreenChange({ api, authenticated: true, selectedSourceId: null }),
    );

    expect(result.current.snapshot.monitoring).toBe(false);
    expect(result.current.canStart).toBe(false);

    await act(async () => {
      await result.current.startMonitoring();
    });
    expect(api.screenChange.start).not.toHaveBeenCalled();
  });

  it('starts monitoring for an explicit selected source', async () => {
    const api = createApi();
    const { result } = renderHook(() =>
      useDesktopScreenChange({
        api,
        authenticated: true,
        selectedSourceId: 'screen:0:0',
      }),
    );

    await waitFor(() => {
      expect(api.screenChange.getSnapshot).toHaveBeenCalled();
    });

    await act(async () => {
      await result.current.startMonitoring();
    });

    expect(api.screenChange.start).toHaveBeenCalledWith({ sourceId: 'screen:0:0' });
    expect(result.current.snapshot.phase).toBe('monitoring');
  });

  it('stops when the selected source is cleared', async () => {
    const api = createApi();
    const { result, rerender } = renderHook(
      ({ selectedSourceId }) =>
        useDesktopScreenChange({ api, authenticated: true, selectedSourceId }),
      { initialProps: { selectedSourceId: 'screen:0:0' as string | null } },
    );

    await act(async () => {
      await result.current.startMonitoring();
    });
    expect(result.current.snapshot.monitoring).toBe(true);

    rerender({ selectedSourceId: null });
    await waitFor(() => {
      expect(api.screenChange.stop).toHaveBeenCalled();
    });
  });
});
