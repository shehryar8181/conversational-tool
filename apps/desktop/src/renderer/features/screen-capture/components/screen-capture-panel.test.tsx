import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { DesktopScreenCaptureSnapshot } from '../../../../shared/types/screen-capture-types.js';
import { INITIAL_SCREEN_VISION_SNAPSHOT } from '../../../../shared/types/screen-vision-types.js';
import { ScreenCapturePanel } from './screen-capture-panel.js';

const baseSnapshot: DesktopScreenCaptureSnapshot = {
  phase: 'idle',
  sources: [],
  selectedSourceId: null,
  capture: null,
  previewUrl: null,
  errorMessage: null,
  errorCode: null,
  operationId: 0,
};

afterEach(() => {
  cleanup();
});

describe('ScreenCapturePanel', () => {
  it('exposes a single live ON/OFF control', () => {
    const onToggleLive = vi.fn();
    render(
      <ScreenCapturePanel
        snapshot={baseSnapshot}
        liveEnabled={false}
        liveStatusLabel="Off"
        onToggleLive={onToggleLive}
        onOpenPicker={vi.fn()}
        onCancelPicker={vi.fn()}
        onSelectSource={vi.fn()}
        onCapture={vi.fn()}
      />,
    );
    expect(screen.getByTestId('screen-capture-live-toggle')).toBeInTheDocument();
    expect(screen.getByTestId('screen-capture-live-status')).toHaveTextContent(/off/i);
    expect(screen.queryByTestId('screen-vision-understand')).not.toBeInTheDocument();
    expect(screen.queryByTestId('screen-vision-coding')).not.toBeInTheDocument();
  });

  it('toggles live screen capture', async () => {
    const user = userEvent.setup();
    const onToggleLive = vi.fn();
    render(
      <ScreenCapturePanel
        snapshot={baseSnapshot}
        liveEnabled={false}
        liveStatusLabel="Off"
        onToggleLive={onToggleLive}
        onOpenPicker={vi.fn()}
        onCancelPicker={vi.fn()}
        onSelectSource={vi.fn()}
        onCapture={vi.fn()}
      />,
    );
    await user.click(screen.getByTestId('screen-capture-live-toggle'));
    expect(onToggleLive).toHaveBeenCalled();
  });

  it('presents distinguishable screen and window sources', async () => {
    const user = userEvent.setup();
    const onSelectSource = vi.fn();
    render(
      <ScreenCapturePanel
        snapshot={{
          ...baseSnapshot,
          phase: 'selecting',
          sources: [
            {
              id: 'screen:0:0',
              kind: 'screen',
              label: 'Display 1',
              thumbnailDataUrl: null,
            },
            {
              id: 'window:1:0',
              kind: 'window',
              label: 'Editor',
              thumbnailDataUrl: null,
            },
          ],
        }}
        liveEnabled={true}
        liveStatusLabel="Reading screen…"
        onToggleLive={vi.fn()}
        onOpenPicker={vi.fn()}
        onCancelPicker={vi.fn()}
        onSelectSource={onSelectSource}
        onCapture={vi.fn()}
      />,
    );

    expect(screen.getByText('Screens')).toBeInTheDocument();
    expect(screen.getByText('Windows')).toBeInTheDocument();
    await user.click(screen.getByRole('option', { name: /Editor/i }));
    expect(onSelectSource).toHaveBeenCalledWith('window:1:0');
  });

  it('shows preview while live without manual analysis buttons', () => {
    render(
      <ScreenCapturePanel
        snapshot={{
          ...baseSnapshot,
          phase: 'ready',
          capture: {
            captureId: 'c1',
            sourceId: 'screen:0:0',
            sourceKind: 'screen',
            sourceLabel: 'Display 1',
            width: 100,
            height: 80,
            capturedAt: new Date().toISOString(),
            mimeType: 'image/png',
            byteLength: 12,
          },
          previewUrl: 'blob:preview',
        }}
        screenVisionSnapshot={{ ...INITIAL_SCREEN_VISION_SNAPSHOT, phase: 'ready' }}
        liveEnabled={true}
        liveStatusLabel="Screen updated"
        onToggleLive={vi.fn()}
        onOpenPicker={vi.fn()}
        onCancelPicker={vi.fn()}
        onSelectSource={vi.fn()}
        onCapture={vi.fn()}
      />,
    );
    expect(screen.getByTestId('screen-capture-preview')).toBeInTheDocument();
    expect(screen.getByTestId('screen-capture-live-status')).toHaveTextContent(/screen updated/i);
    expect(screen.queryByTestId('screen-vision-understand')).not.toBeInTheDocument();
    expect(screen.queryByTestId('screen-change-controls')).not.toBeInTheDocument();
  });
});
