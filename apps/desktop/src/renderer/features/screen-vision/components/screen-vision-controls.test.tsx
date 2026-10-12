import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { INITIAL_SCREEN_VISION_SNAPSHOT } from '../../../../shared/types/screen-vision-types.js';
import { ScreenVisionControls } from './screen-vision-controls.js';

describe('ScreenVisionControls', () => {
  afterEach(() => {
    cleanup();
  });

  it('disables understand and coding actions when no capture is ready', async () => {
    const user = userEvent.setup();
    const onUnderstand = vi.fn();
    const onScreenCoding = vi.fn();
    render(
      <ScreenVisionControls
        snapshot={INITIAL_SCREEN_VISION_SNAPSHOT}
        canUnderstand={false}
        canScreenCode={false}
        showDisclosure={false}
        onUnderstand={onUnderstand}
        onScreenCoding={onScreenCoding}
        onCodingInstructionChange={vi.fn()}
        onAcknowledgeAndContinue={vi.fn()}
        onCancelDisclosure={vi.fn()}
      />,
    );
    expect(screen.getByTestId('screen-vision-understand')).toBeDisabled();
    expect(screen.getByTestId('screen-vision-coding')).toBeDisabled();
    await user.click(screen.getByTestId('screen-vision-understand'));
    await user.click(screen.getByTestId('screen-vision-coding'));
    expect(onUnderstand).not.toHaveBeenCalled();
    expect(onScreenCoding).not.toHaveBeenCalled();
  });

  it('shows disclosure and confirms without treating cancel as consent', async () => {
    const user = userEvent.setup();
    const onAcknowledge = vi.fn();
    const onCancel = vi.fn();
    render(
      <ScreenVisionControls
        snapshot={{
          ...INITIAL_SCREEN_VISION_SNAPSHOT,
          phase: 'awaiting_consent',
          pendingAction: 'coding',
        }}
        canUnderstand
        canScreenCode
        showDisclosure
        onUnderstand={vi.fn()}
        onScreenCoding={vi.fn()}
        onCodingInstructionChange={vi.fn()}
        onAcknowledgeAndContinue={onAcknowledge}
        onCancelDisclosure={onCancel}
      />,
    );
    const disclosure = screen.getByTestId('screen-vision-disclosure');
    expect(disclosure).toBeInTheDocument();
    expect(within(disclosure).getByText(/Send screenshot for coding assistance/i)).toBeInTheDocument();
    await user.click(screen.getByTestId('screen-vision-disclosure-confirm'));
    expect(onAcknowledge).toHaveBeenCalledTimes(1);
  });

  it('shows analyzing and coding progress states', () => {
    const { rerender } = render(
      <ScreenVisionControls
        snapshot={{ ...INITIAL_SCREEN_VISION_SNAPSHOT, phase: 'analyzing', pendingAction: 'understand' }}
        canUnderstand={false}
        canScreenCode={false}
        showDisclosure={false}
        onUnderstand={vi.fn()}
        onScreenCoding={vi.fn()}
        onCodingInstructionChange={vi.fn()}
        onAcknowledgeAndContinue={vi.fn()}
        onCancelDisclosure={vi.fn()}
      />,
    );
    expect(screen.getByTestId('screen-vision-status')).toHaveTextContent(/Analyzing/i);

    rerender(
      <ScreenVisionControls
        snapshot={{ ...INITIAL_SCREEN_VISION_SNAPSHOT, phase: 'analyzing', pendingAction: 'coding' }}
        canUnderstand={false}
        canScreenCode={false}
        showDisclosure={false}
        onUnderstand={vi.fn()}
        onScreenCoding={vi.fn()}
        onCodingInstructionChange={vi.fn()}
        onAcknowledgeAndContinue={vi.fn()}
        onCancelDisclosure={vi.fn()}
      />,
    );
    expect(screen.getByTestId('screen-vision-status')).toHaveTextContent(/Solving coding problem/i);
  });

  it('accepts an optional coding instruction without submitting on type', async () => {
    const user = userEvent.setup();
    const onInstruction = vi.fn();
    const onScreenCoding = vi.fn();
    render(
      <ScreenVisionControls
        snapshot={INITIAL_SCREEN_VISION_SNAPSHOT}
        canUnderstand
        canScreenCode
        showDisclosure={false}
        codingInstruction=""
        onUnderstand={vi.fn()}
        onScreenCoding={onScreenCoding}
        onCodingInstructionChange={onInstruction}
        onAcknowledgeAndContinue={vi.fn()}
        onCancelDisclosure={vi.fn()}
      />,
    );
    await user.type(screen.getByTestId('screen-vision-coding-instruction'), 'Solve in Python');
    expect(onInstruction).toHaveBeenCalled();
    expect(onScreenCoding).not.toHaveBeenCalled();
  });
});
