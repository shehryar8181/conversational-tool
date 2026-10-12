import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { INITIAL_SCREEN_VISION_SNAPSHOT } from '../../../../shared/types/screen-vision-types.js';
import { ScreenVisionControls } from './screen-vision-controls.js';

describe('ScreenVisionControls', () => {
  afterEach(() => {
    cleanup();
  });

  it('disables understand, coding, and debugging actions when no capture is ready', async () => {
    const user = userEvent.setup();
    const onUnderstand = vi.fn();
    const onScreenCoding = vi.fn();
    const onScreenDebugging = vi.fn();
    render(
      <ScreenVisionControls
        snapshot={INITIAL_SCREEN_VISION_SNAPSHOT}
        canUnderstand={false}
        canScreenCode={false}
        canScreenDebug={false}
        showDisclosure={false}
        onUnderstand={onUnderstand}
        onScreenCoding={onScreenCoding}
        onScreenDebugging={onScreenDebugging}
        onCodingInstructionChange={vi.fn()}
        onDebuggingInstructionChange={vi.fn()}
        onAcknowledgeAndContinue={vi.fn()}
        onCancelDisclosure={vi.fn()}
      />,
    );
    expect(screen.getByTestId('screen-vision-understand')).toBeDisabled();
    expect(screen.getByTestId('screen-vision-coding')).toBeDisabled();
    expect(screen.getByTestId('screen-vision-debugging')).toBeDisabled();
    await user.click(screen.getByTestId('screen-vision-debugging'));
    expect(onScreenDebugging).not.toHaveBeenCalled();
  });

  it('shows debugging disclosure and confirms without treating cancel as consent', async () => {
    const user = userEvent.setup();
    const onAcknowledge = vi.fn();
    render(
      <ScreenVisionControls
        snapshot={{
          ...INITIAL_SCREEN_VISION_SNAPSHOT,
          phase: 'awaiting_consent',
          pendingAction: 'debugging',
        }}
        canUnderstand
        canScreenCode
        canScreenDebug
        showDisclosure
        onUnderstand={vi.fn()}
        onScreenCoding={vi.fn()}
        onScreenDebugging={vi.fn()}
        onCodingInstructionChange={vi.fn()}
        onDebuggingInstructionChange={vi.fn()}
        onAcknowledgeAndContinue={onAcknowledge}
        onCancelDisclosure={vi.fn()}
      />,
    );
    const disclosure = screen.getByTestId('screen-vision-disclosure');
    expect(within(disclosure).getByText(/Send screenshot for debugging assistance/i)).toBeInTheDocument();
    await user.click(screen.getByTestId('screen-vision-disclosure-confirm'));
    expect(onAcknowledge).toHaveBeenCalledTimes(1);
  });

  it('shows analyzing, coding, and debugging progress states', () => {
    const { rerender } = render(
      <ScreenVisionControls
        snapshot={{
          ...INITIAL_SCREEN_VISION_SNAPSHOT,
          phase: 'analyzing',
          pendingAction: 'understand',
        }}
        canUnderstand={false}
        canScreenCode={false}
        canScreenDebug={false}
        showDisclosure={false}
        onUnderstand={vi.fn()}
        onScreenCoding={vi.fn()}
        onScreenDebugging={vi.fn()}
        onCodingInstructionChange={vi.fn()}
        onDebuggingInstructionChange={vi.fn()}
        onAcknowledgeAndContinue={vi.fn()}
        onCancelDisclosure={vi.fn()}
      />,
    );
    expect(screen.getByTestId('screen-vision-status')).toHaveTextContent(/Analyzing/i);

    rerender(
      <ScreenVisionControls
        snapshot={{
          ...INITIAL_SCREEN_VISION_SNAPSHOT,
          phase: 'analyzing',
          pendingAction: 'debugging',
        }}
        canUnderstand={false}
        canScreenCode={false}
        canScreenDebug={false}
        showDisclosure={false}
        onUnderstand={vi.fn()}
        onScreenCoding={vi.fn()}
        onScreenDebugging={vi.fn()}
        onCodingInstructionChange={vi.fn()}
        onDebuggingInstructionChange={vi.fn()}
        onAcknowledgeAndContinue={vi.fn()}
        onCancelDisclosure={vi.fn()}
      />,
    );
    expect(screen.getByTestId('screen-vision-status')).toHaveTextContent(/Diagnosing screen/i);
  });

  it('accepts an optional debugging instruction without submitting on type', async () => {
    const user = userEvent.setup();
    const onInstruction = vi.fn();
    const onScreenDebugging = vi.fn();
    render(
      <ScreenVisionControls
        snapshot={INITIAL_SCREEN_VISION_SNAPSHOT}
        canUnderstand
        canScreenCode
        canScreenDebug
        showDisclosure={false}
        debuggingInstruction=""
        onUnderstand={vi.fn()}
        onScreenCoding={vi.fn()}
        onScreenDebugging={onScreenDebugging}
        onCodingInstructionChange={vi.fn()}
        onDebuggingInstructionChange={onInstruction}
        onAcknowledgeAndContinue={vi.fn()}
        onCancelDisclosure={vi.fn()}
      />,
    );
    await user.type(
      screen.getByTestId('screen-vision-debugging-instruction'),
      'Explain this stack trace',
    );
    expect(onInstruction).toHaveBeenCalled();
    expect(onScreenDebugging).not.toHaveBeenCalled();
  });
});
