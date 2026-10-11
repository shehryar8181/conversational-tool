import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { INITIAL_SCREEN_CHANGE_SNAPSHOT } from '../../../../shared/types/screen-change-types.js';
import { ScreenChangeControls } from './screen-change-controls.js';

describe('ScreenChangeControls', () => {
  afterEach(() => {
    cleanup();
  });
  it('shows start when stopped and disables without a valid source', async () => {
    const user = userEvent.setup();
    const onStart = vi.fn();
    render(
      <ScreenChangeControls
        snapshot={INITIAL_SCREEN_CHANGE_SNAPSHOT}
        sourceLabel={null}
        canStart={false}
        onStart={onStart}
        onStop={vi.fn()}
      />,
    );

    expect(screen.getByTestId('screen-change-status')).toHaveTextContent('Stopped');
    expect(screen.getByTestId('screen-change-start')).toBeDisabled();
    await user.click(screen.getByTestId('screen-change-start'));
    expect(onStart).not.toHaveBeenCalled();
  });

  it('starts monitoring when a source is available', async () => {
    const user = userEvent.setup();
    const onStart = vi.fn();
    render(
      <ScreenChangeControls
        snapshot={INITIAL_SCREEN_CHANGE_SNAPSHOT}
        sourceLabel="Display 1"
        canStart
        onStart={onStart}
        onStop={vi.fn()}
      />,
    );

    await user.click(screen.getByTestId('screen-change-start'));
    expect(onStart).toHaveBeenCalledTimes(1);
  });

  it('shows change detected status and stop control while active', async () => {
    const user = userEvent.setup();
    const onStop = vi.fn();
    render(
      <ScreenChangeControls
        snapshot={{
          ...INITIAL_SCREEN_CHANGE_SNAPSHOT,
          phase: 'change_detected',
          monitoring: true,
          sourceId: 'screen:0:0',
          sourceLabel: 'Display 1',
          sourceKind: 'screen',
          lastChange: {
            sequence: 1,
            detectedAt: '2026-01-01T12:00:00.000Z',
            sourceId: 'screen:0:0',
            sourceLabel: 'Display 1',
            sourceKind: 'screen',
            reason: 'visual_difference',
            changedPixelRatio: 0.2,
            meanAbsoluteDifference: 40,
          },
        }}
        sourceLabel="Display 1"
        canStart={false}
        onStart={vi.fn()}
        onStop={onStop}
      />,
    );

    expect(screen.getByTestId('screen-change-status')).toHaveTextContent('Change detected');
    expect(screen.getByTestId('screen-change-event')).toHaveTextContent(/Screen changed/i);
    await user.click(screen.getByTestId('screen-change-stop'));
    expect(onStop).toHaveBeenCalledTimes(1);
  });

  it('surfaces capture failures', () => {
    render(
      <ScreenChangeControls
        snapshot={{
          ...INITIAL_SCREEN_CHANGE_SNAPSHOT,
          phase: 'capture_failed',
          errorMessage: 'Unable to sample the selected source.',
          errorCode: 'capture_failed',
        }}
        sourceLabel="Display 1"
        canStart
        onStart={vi.fn()}
        onStop={vi.fn()}
      />,
    );

    expect(screen.getByTestId('screen-change-error')).toHaveTextContent(/Unable to sample/i);
  });
});
