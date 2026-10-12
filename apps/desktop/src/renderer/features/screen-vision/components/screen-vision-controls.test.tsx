import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { INITIAL_SCREEN_VISION_SNAPSHOT } from '../../../../shared/types/screen-vision-types.js';
import { ScreenVisionControls } from './screen-vision-controls.js';

describe('ScreenVisionControls', () => {
  afterEach(() => {
    cleanup();
  });

  it('disables understand without a capture', async () => {
    const user = userEvent.setup();
    const onUnderstand = vi.fn();
    render(
      <ScreenVisionControls
        snapshot={INITIAL_SCREEN_VISION_SNAPSHOT}
        canUnderstand={false}
        showDisclosure={false}
        onUnderstand={onUnderstand}
        onAcknowledgeAndUnderstand={vi.fn()}
        onCancelDisclosure={vi.fn()}
      />,
    );
    expect(screen.getByTestId('screen-vision-understand')).toBeDisabled();
    await user.click(screen.getByTestId('screen-vision-understand'));
    expect(onUnderstand).not.toHaveBeenCalled();
  });

  it('shows disclosure and requires affirmative consent', async () => {
    const user = userEvent.setup();
    const onAck = vi.fn();
    const onCancel = vi.fn();
    render(
      <ScreenVisionControls
        snapshot={{ ...INITIAL_SCREEN_VISION_SNAPSHOT, phase: 'awaiting_consent' }}
        canUnderstand
        showDisclosure
        onUnderstand={vi.fn()}
        onAcknowledgeAndUnderstand={onAck}
        onCancelDisclosure={onCancel}
      />,
    );
    expect(screen.getByTestId('screen-vision-disclosure')).toBeInTheDocument();
    await user.click(screen.getByTestId('screen-vision-disclosure-confirm'));
    expect(onAck).toHaveBeenCalledTimes(1);
  });

  it('shows analyzing status while a request is in flight', () => {
    render(
      <ScreenVisionControls
        snapshot={{ ...INITIAL_SCREEN_VISION_SNAPSHOT, phase: 'analyzing' }}
        canUnderstand={false}
        showDisclosure={false}
        onUnderstand={vi.fn()}
        onAcknowledgeAndUnderstand={vi.fn()}
        onCancelDisclosure={vi.fn()}
      />,
    );
    expect(screen.getByTestId('screen-vision-status')).toHaveTextContent(/Analyzing/i);
  });
});
