import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { INITIAL_ASSISTANCE_SNAPSHOT } from '../../../../shared/types/assistance-types.js';
import { INITIAL_AUDIO_SOURCE_SNAPSHOT } from '../../../../shared/types/audio-source-types.js';
import { INITIAL_LANGUAGE_BARRIER_SNAPSHOT } from '../../../../shared/types/language-barrier-types.js';
import { SettingsPanel, type SettingsPanelProps } from './settings-panel.js';

function renderSettings(overrides?: Partial<SettingsPanelProps>) {
  const props: SettingsPanelProps = {
    assistance: INITIAL_ASSISTANCE_SNAPSHOT,
    audio: INITIAL_AUDIO_SOURCE_SNAPSHOT,
    recording: false,
    showDisclosure: false,
    personalizationEnabled: false,
    showPersonalizationDisclosure: false,
    onRefreshDevices: vi.fn(),
    onSourceKindChange: vi.fn(),
    onMicrophoneDeviceChange: vi.fn(),
    onApplicationSourceChange: vi.fn(),
    onToggleAutomatic: vi.fn(),
    onAcknowledgeDisclosure: vi.fn(),
    onCancelDisclosure: vi.fn(),
    onTogglePersonalization: vi.fn(),
    onAcknowledgePersonalizationDisclosure: vi.fn(),
    onCancelPersonalizationDisclosure: vi.fn(),
    onModeChange: vi.fn(),
    onStyleChange: vi.fn(),
    onLanguageChange: vi.fn(),
    onInputLanguageChange: vi.fn(),
    languageBarrier: INITIAL_LANGUAGE_BARRIER_SNAPSHOT,
    onToggleLanguageBarrier: vi.fn(),
    onLanguageBarrierSourceChange: vi.fn(),
    onLanguageBarrierComprehensionChange: vi.fn(),
    onLanguageBarrierReplyChange: vi.fn(),
    ...overrides,
  };
  return render(<SettingsPanel {...props} />);
}

describe('SettingsPanel', () => {
  afterEach(() => {
    cleanup();
  });

  it('exposes audio source and answer assistance controls', async () => {
    const user = userEvent.setup();
    const onSourceKindChange = vi.fn();
    const onToggleAutomatic = vi.fn();

    renderSettings({
      onSourceKindChange,
      onToggleAutomatic,
    });

    expect(screen.getByText(/audio input/i)).toBeInTheDocument();
    expect(screen.getByText(/ai answer behavior/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/audio source type/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/microphone device/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/automatic answers/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/use my profile to personalize answers/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/conversation mode/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/response style/i)).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Transcription language' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Response language' })).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: /automatic answers/i })).toBeChecked();
    expect(screen.getByRole('switch', { name: /language barrier assistance/i })).not.toBeChecked();
    expect(screen.getByRole('option', { name: /behavioral interview/i })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /technical interview/i })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /system design/i })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /^coding$/i })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /^debugging$/i })).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText(/audio source type/i), 'system');
    expect(onSourceKindChange).toHaveBeenCalledWith('system');
  });

  it('notifies when language barrier assistance is toggled', async () => {
    const user = userEvent.setup();
    const onToggleLanguageBarrier = vi.fn();
    renderSettings({ onToggleLanguageBarrier });
    await user.click(screen.getByRole('switch', { name: /language barrier assistance/i }));
    expect(onToggleLanguageBarrier).toHaveBeenCalledWith(true);
  });

  it('shows language-pair controls when language barrier is enabled', () => {
    renderSettings({
      languageBarrier: {
        ...INITIAL_LANGUAGE_BARRIER_SNAPSHOT,
        enabled: true,
        phase: 'active',
      },
    });
    expect(screen.getByLabelText(/language barrier source language/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/language barrier comprehension language/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/language barrier reply language/i)).toBeInTheDocument();
  });

  it('notifies when behavioral interview mode is selected', async () => {
    const user = userEvent.setup();
    const onModeChange = vi.fn();
    renderSettings({ onModeChange });
    await user.selectOptions(screen.getByLabelText(/conversation mode/i), 'behavioral_interview');
    expect(onModeChange).toHaveBeenCalledWith('behavioral_interview');
  });

  it('notifies when technical interview mode is selected', async () => {
    const user = userEvent.setup();
    const onModeChange = vi.fn();
    renderSettings({ onModeChange });
    await user.selectOptions(screen.getByLabelText(/conversation mode/i), 'technical_interview');
    expect(onModeChange).toHaveBeenCalledWith('technical_interview');
  });

  it('notifies when system design mode is selected', async () => {
    const user = userEvent.setup();
    const onModeChange = vi.fn();
    renderSettings({ onModeChange });
    await user.selectOptions(screen.getByLabelText(/conversation mode/i), 'system_design');
    expect(onModeChange).toHaveBeenCalledWith('system_design');
  });

  it('notifies when coding mode is selected', async () => {
    const user = userEvent.setup();
    const onModeChange = vi.fn();
    renderSettings({ onModeChange });
    await user.selectOptions(screen.getByLabelText(/conversation mode/i), 'coding');
    expect(onModeChange).toHaveBeenCalledWith('coding');
  });

  it('notifies when debugging mode is selected', async () => {
    const user = userEvent.setup();
    const onModeChange = vi.fn();
    renderSettings({ onModeChange });
    await user.selectOptions(screen.getByLabelText(/conversation mode/i), 'debugging');
    expect(onModeChange).toHaveBeenCalledWith('debugging');
  });

  it('disables source changes while recording and documents unsupported app capture', () => {
    renderSettings({
      audio: {
        ...INITIAL_AUDIO_SOURCE_SNAPSHOT,
        kind: 'application',
      },
      recording: true,
    });

    expect(screen.getByText(/recording in progress/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/audio source type/i)).toBeDisabled();
    expect(screen.getByText(/application audio unavailable/i)).toBeInTheDocument();
  });
});
