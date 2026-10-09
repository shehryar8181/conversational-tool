import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { DesktopAPI } from '../../../../shared/types/desktop-api.js';
import { AssistantShell } from './assistant-shell.js';

function createMockApi(overrides?: Partial<DesktopAPI['windowControls']>): DesktopAPI {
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
      productName: 'Conversational Tool',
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
      ...overrides,
    },
  };
}

describe('AssistantShell', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('renders the ready shell without fake listening or answer content', async () => {
    window.desktopAPI = createMockApi();

    render(<AssistantShell />);

    expect(await screen.findAllByText('Conversational Tool')).not.toHaveLength(0);
    expect(screen.getByText(/not available yet/i)).toBeInTheDocument();
    expect(screen.getByText('Not listening')).toBeInTheDocument();
    expect(screen.queryByText(/listening…/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/generated answer/i)).not.toBeInTheDocument();
    expect(screen.getByLabelText(/disable always on top/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/minimize window/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/close window/i)).toBeInTheDocument();
  });

  it('invokes approved preload window controls', async () => {
    const user = userEvent.setup();
    const api = createMockApi();
    window.desktopAPI = api;

    render(<AssistantShell />);
    await screen.findByText('Assistant shell');

    await user.click(screen.getByLabelText(/minimize window/i));
    await waitFor(() => expect(api.windowControls.minimize).toHaveBeenCalledTimes(1));

    await user.click(screen.getByLabelText(/disable always on top/i));
    await waitFor(() => expect(api.windowControls.setAlwaysOnTop).toHaveBeenCalledWith(false));
  });

  it('surfaces safe errors when a window operation fails', async () => {
    const user = userEvent.setup();
    const api = createMockApi({
      minimize: vi.fn(async () => {
        throw new Error('Window operation failed');
      }),
    });
    window.desktopAPI = api;

    render(<AssistantShell />);
    await screen.findByText('Assistant shell');

    await user.click(screen.getByLabelText(/minimize window/i));
    expect(await screen.findByRole('alert')).toHaveTextContent('Window operation failed');
  });
});
