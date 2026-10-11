import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { DesktopScreenCaptureSnapshot } from '../../../../shared/types/screen-capture-types.js';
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
  it('exposes a screen capture action', () => {
    render(
      <ScreenCapturePanel
        snapshot={baseSnapshot}
        onOpenPicker={vi.fn()}
        onCancelPicker={vi.fn()}
        onSelectSource={vi.fn()}
        onCapture={vi.fn()}
        onRecapture={vi.fn()}
        onClear={vi.fn()}
      />,
    );
    expect(screen.getByTestId('screen-capture-open')).toBeInTheDocument();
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
        onOpenPicker={vi.fn()}
        onCancelPicker={vi.fn()}
        onSelectSource={onSelectSource}
        onCapture={vi.fn()}
        onRecapture={vi.fn()}
        onClear={vi.fn()}
      />,
    );

    expect(screen.getByText('Screens')).toBeInTheDocument();
    expect(screen.getByText('Windows')).toBeInTheDocument();
    await user.click(screen.getByRole('option', { name: /Editor/i }));
    expect(onSelectSource).toHaveBeenCalledWith('window:1:0');
  });

  it('shows preview metadata and clear/recapture controls after capture', async () => {
    const user = userEvent.setup();
    const onClear = vi.fn();
    const onRecapture = vi.fn();
    render(
      <ScreenCapturePanel
        snapshot={{
          ...baseSnapshot,
          phase: 'ready',
          capture: {
            captureId: '11111111-1111-4111-8111-111111111111',
            sourceId: 'screen:0:0',
            sourceKind: 'screen',
            sourceLabel: 'Display 1',
            width: 1280,
            height: 720,
            capturedAt: '2026-10-11T12:00:00.000Z',
            mimeType: 'image/png',
            byteLength: 12,
          },
          previewUrl: 'data:image/png;base64,aaaa',
        }}
        onOpenPicker={vi.fn()}
        onCancelPicker={vi.fn()}
        onSelectSource={vi.fn()}
        onCapture={vi.fn()}
        onRecapture={onRecapture}
        onClear={onClear}
      />,
    );

    expect(screen.getByTestId('screen-capture-preview')).toBeInTheDocument();
    expect(screen.getByText('1280×720')).toBeInTheDocument();
    await user.click(screen.getByTestId('screen-capture-clear'));
    expect(onClear).toHaveBeenCalled();
    await user.click(screen.getByTestId('screen-capture-recapture'));
    expect(onRecapture).toHaveBeenCalled();
  });

  it('disables capture until a source is selected', () => {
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
          ],
        }}
        onOpenPicker={vi.fn()}
        onCancelPicker={vi.fn()}
        onSelectSource={vi.fn()}
        onCapture={vi.fn()}
        onRecapture={vi.fn()}
        onClear={vi.fn()}
      />,
    );
    expect(screen.getByTestId('screen-capture-confirm')).toBeDisabled();
  });

  it('shows a retry action when enumeration fails with no sources', async () => {
    const user = userEvent.setup();
    const onOpenPicker = vi.fn();
    render(
      <ScreenCapturePanel
        snapshot={{
          ...baseSnapshot,
          phase: 'selecting',
          sources: [],
          errorMessage: 'Looking for screens and windows took too long. Try again.',
          errorCode: 'timeout',
        }}
        onOpenPicker={onOpenPicker}
        onCancelPicker={vi.fn()}
        onSelectSource={vi.fn()}
        onCapture={vi.fn()}
        onRecapture={vi.fn()}
        onClear={vi.fn()}
      />,
    );

    expect(screen.getByTestId('screen-capture-picker-error')).toHaveTextContent(/too long/i);
    await user.click(screen.getByTestId('screen-capture-retry'));
    expect(onOpenPicker).toHaveBeenCalled();
  });
});
