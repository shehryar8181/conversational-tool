import type { ReactNode } from 'react';
import { Languages, Mic, RefreshCw, ShieldCheck, Sparkles } from 'lucide-react';

import {
  ASSISTANCE_CONVERSATION_MODES,
  ASSISTANCE_INPUT_LANGUAGE_PRESETS,
  ASSISTANCE_LANGUAGE_PRESETS,
  ASSISTANCE_RESPONSE_STYLES,
} from '@project/realtime/browser';
import { Alert, AlertDescription, AlertTitle, Button, Switch } from '@project/ui';

import type { DesktopAssistanceSnapshot } from '../../../../shared/types/assistance-types.js';
import type {
  AudioSourceKind,
  DesktopAudioSourceSnapshot,
} from '../../../../shared/types/audio-source-types.js';
import type { DesktopLanguageBarrierSnapshot } from '../../../../shared/types/language-barrier-types.js';
import { ProductAnalyticsSettings } from '../../product-analytics/components/product-analytics-settings.js';
import {
  SegmentedControl,
  SettingsField,
  SettingsNav,
  SettingsRow,
  SettingsSection,
} from './settings-layout.js';

type ConversationMode = (typeof ASSISTANCE_CONVERSATION_MODES)[number];

const MODE_LABELS: Record<ConversationMode, string> = {
  general: 'General',
  interview: 'Interview',
  behavioral_interview: 'Behavioral interview',
  technical_interview: 'Technical interview',
  system_design: 'System design',
  coding: 'Coding',
  debugging: 'Debugging',
  meeting: 'Meeting',
  client_call: 'Client / Business',
  language_support: 'Language support',
};

const MODE_DESCRIPTIONS: Record<ConversationMode, string> = {
  general: 'Balanced help for any conversation.',
  interview: 'Clear, confident answers to interview questions.',
  behavioral_interview: 'Story-shaped answers drawn from your experience.',
  technical_interview: 'Precise technical explanations with trade-offs.',
  system_design: 'Structured designs: requirements, components, and scale.',
  coding: 'Approach, complexity, and clean code.',
  debugging: 'Hypotheses, diagnostics, and likely fixes.',
  meeting: 'Summaries, decisions, and action items.',
  client_call: 'Clarified requirements and follow-up drafts.',
  language_support: 'Help understanding and replying across languages.',
};

const STYLE_LABELS: Record<(typeof ASSISTANCE_RESPONSE_STYLES)[number], string> = {
  concise: 'Concise',
  balanced: 'Balanced',
  detailed: 'Detailed',
};

const STYLE_OPTIONS = ASSISTANCE_RESPONSE_STYLES.map((style) => ({
  value: style,
  label: STYLE_LABELS[style],
}));

const LANGUAGE_LABELS: Record<string, string> = {
  same: 'Same as conversation',
  auto: 'Automatic (provider-supported)',
  en: 'English',
  ur: 'Urdu',
  es: 'Spanish',
  fr: 'French',
  de: 'German',
  ar: 'Arabic',
  hi: 'Hindi',
  zh: 'Chinese',
};

const BARRIER_TARGET_LANGUAGES = ASSISTANCE_LANGUAGE_PRESETS.filter(
  (language) => language !== 'same',
);

const NAV_ITEMS = [
  { id: 'settings-audio', label: 'Audio' },
  { id: 'settings-answers', label: 'Answers' },
  { id: 'settings-language', label: 'Language' },
  { id: 'settings-privacy', label: 'Privacy' },
  { id: 'settings-updates', label: 'Updates' },
] as const;

export interface SettingsPanelProps {
  readonly assistance: DesktopAssistanceSnapshot;
  readonly audio: DesktopAudioSourceSnapshot;
  readonly recording: boolean;
  readonly showDisclosure: boolean;
  readonly personalizationEnabled: boolean;
  readonly showPersonalizationDisclosure: boolean;
  readonly onRefreshDevices: () => void;
  readonly onSourceKindChange: (kind: AudioSourceKind) => void;
  readonly onMicrophoneDeviceChange: (deviceId: string) => void;
  readonly onApplicationSourceChange: (sourceId: string) => void;
  readonly onToggleAutomatic: (enabled: boolean) => void;
  readonly onAcknowledgeDisclosure: () => void;
  readonly onCancelDisclosure: () => void;
  readonly onTogglePersonalization: (enabled: boolean) => void;
  readonly onAcknowledgePersonalizationDisclosure: () => void;
  readonly onCancelPersonalizationDisclosure: () => void;
  readonly onModeChange: (mode: DesktopAssistanceSnapshot['conversationMode']) => void;
  readonly onStyleChange: (style: DesktopAssistanceSnapshot['responseStyle']) => void;
  readonly onLanguageChange: (language: string) => void;
  readonly onInputLanguageChange: (language: string) => void;
  readonly languageBarrier: DesktopLanguageBarrierSnapshot;
  readonly onToggleLanguageBarrier: (enabled: boolean) => void;
  readonly onLanguageBarrierSourceChange: (language: string) => void;
  readonly onLanguageBarrierComprehensionChange: (language: string) => void;
  readonly onLanguageBarrierReplyChange: (language: string) => void;
  /** Extra sections rendered after the built-in ones (updates, about). */
  readonly children?: ReactNode;
}

function languageOptions(languages: readonly string[]) {
  return languages.map((language) => (
    <option key={language} value={language}>
      {LANGUAGE_LABELS[language] ?? language}
    </option>
  ));
}

export function SettingsPanel({
  assistance,
  audio,
  recording,
  showDisclosure,
  personalizationEnabled,
  showPersonalizationDisclosure,
  onRefreshDevices,
  onSourceKindChange,
  onMicrophoneDeviceChange,
  onApplicationSourceChange,
  onToggleAutomatic,
  onAcknowledgeDisclosure,
  onCancelDisclosure,
  onTogglePersonalization,
  onAcknowledgePersonalizationDisclosure,
  onCancelPersonalizationDisclosure,
  onModeChange,
  onStyleChange,
  onLanguageChange,
  onInputLanguageChange,
  languageBarrier,
  onToggleLanguageBarrier,
  onLanguageBarrierSourceChange,
  onLanguageBarrierComprehensionChange,
  onLanguageBarrierReplyChange,
  children,
}: SettingsPanelProps) {
  return (
    <div className="flex flex-col gap-5 pb-2">
      <div className="px-1 pt-1">
        <h1 className="text-lg font-semibold tracking-[-0.025em] text-foreground">Settings</h1>
        <p className="text-xs text-muted-foreground">
          Tune how Cue listens, answers, and protects your data.
        </p>
      </div>

      <SettingsNav items={NAV_ITEMS} />

      <SettingsSection
        id="settings-audio"
        icon={Mic}
        tone="cyan"
        title="Audio input"
        description="Choose what Cue listens to."
      >
        {recording ? (
          <div className="cue-settings-row">
            <Alert role="status">
              <AlertTitle>Recording in progress</AlertTitle>
              <AlertDescription>
                Stop listening in the Assistant view before switching audio sources.
              </AlertDescription>
            </Alert>
          </div>
        ) : null}

        <div className="cue-settings-row">
          <SettingsField label="Source type">
            <select
              value={audio.kind}
              disabled={recording}
              onChange={(event) => onSourceKindChange(event.target.value as AudioSourceKind)}
              aria-label="Audio source type"
            >
              <option value="microphone">Microphone</option>
              <option value="system" disabled={!audio.systemAudioSupported}>
                System audio
              </option>
              <option value="application" disabled={!audio.applicationAudioSupported}>
                Specific application
              </option>
            </select>
          </SettingsField>

          {audio.kind === 'microphone' ? (
            <div className="flex items-end gap-2">
              <SettingsField label="Microphone device" className="flex-1">
                <select
                  value={audio.microphoneDeviceId ?? ''}
                  disabled={recording}
                  onChange={(event) => onMicrophoneDeviceChange(event.target.value)}
                  aria-label="Microphone device"
                >
                  <option value="">Default microphone</option>
                  {audio.microphones.map((device) => (
                    <option key={device.deviceId} value={device.deviceId}>
                      {device.label}
                    </option>
                  ))}
                </select>
              </SettingsField>
              <button
                type="button"
                className="cue-icon-btn"
                onClick={onRefreshDevices}
                disabled={recording}
                aria-label="Refresh devices"
                title="Refresh devices"
              >
                <RefreshCw aria-hidden="true" />
              </button>
            </div>
          ) : null}

          {audio.kind === 'system' ? (
            <Alert role="status">
              <AlertTitle>System audio</AlertTitle>
              <AlertDescription>
                Captures Windows playback (loopback), which may include notifications and multiple
                apps. Video from display capture is discarded immediately when required by the
                platform API.
              </AlertDescription>
            </Alert>
          ) : null}

          {audio.kind === 'application' ? (
            <>
              <Alert variant="destructive" role="status">
                <AlertTitle>Application audio unavailable</AlertTitle>
                <AlertDescription>{audio.applicationAudioNote}</AlertDescription>
              </Alert>
              <SettingsField label="Visible applications">
                <select
                  value={audio.applicationSourceId ?? ''}
                  disabled
                  onChange={(event) => onApplicationSourceChange(event.target.value)}
                  aria-label="Application audio source"
                >
                  <option value="">No isolated app capture</option>
                  {audio.applications.map((source) => (
                    <option key={source.id} value={source.id}>
                      {source.name}
                    </option>
                  ))}
                </select>
              </SettingsField>
            </>
          ) : null}

          {audio.kind !== 'microphone' ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onRefreshDevices}
              disabled={recording}
              className="self-start"
            >
              <RefreshCw aria-hidden="true" />
              Refresh devices
            </Button>
          ) : null}

          {audio.errorMessage ? (
            <p className="text-xs text-destructive" role="alert">
              {audio.errorMessage}
            </p>
          ) : null}

          <p className="text-[11px] leading-relaxed text-muted-foreground/80">
            Opening Settings never starts capture. Stop listening before changing source while a
            session is active.
          </p>
        </div>
      </SettingsSection>

      <SettingsSection
        id="settings-answers"
        icon={Sparkles}
        tone="violet"
        title="AI answer behavior"
        description="Applies to manual and automatic suggestions."
      >
        {showDisclosure ? (
          <div className="cue-settings-row">
            <Alert role="alertdialog" aria-label="AI processing disclosure">
              <AlertTitle>AI processing disclosure</AlertTitle>
              <AlertDescription>
                Automatic answers send finalized conversation text to the configured AI model to
                generate reply ideas. This is separate from speech transcription. The app never
                speaks, sends, or types a suggestion into another application.
              </AlertDescription>
              <div className="mt-3 flex gap-2">
                <Button type="button" size="sm" onClick={onAcknowledgeDisclosure}>
                  Acknowledge and enable
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={onCancelDisclosure}>
                  Not now
                </Button>
              </div>
            </Alert>
          </div>
        ) : null}

        <SettingsRow
          title="Automatic answers"
          htmlFor="settings-assistance-auto"
          description={
            <>
              Suggests replies from finalized turns only. Settings sync after you start listening.
              <span className="mt-1.5 flex">
                <span
                  className="cue-chip h-5 px-2 text-[10px]"
                  data-tone={assistance.disclosureAcknowledged ? 'ok' : 'warn'}
                >
                  <span className="cue-dot" />
                  {assistance.disclosureAcknowledged
                    ? 'Disclosure acknowledged'
                    : 'Disclosure required before AI processing starts'}
                </span>
              </span>
            </>
          }
          control={
            <Switch
              id="settings-assistance-auto"
              checked={assistance.automaticEnabled}
              onCheckedChange={onToggleAutomatic}
              aria-label="Automatic answers"
            />
          }
        />

        <div className="cue-settings-row">
          <SettingsField label="Mode" hint={MODE_DESCRIPTIONS[assistance.conversationMode]}>
            <select
              value={assistance.conversationMode}
              onChange={(event) =>
                onModeChange(event.target.value as DesktopAssistanceSnapshot['conversationMode'])
              }
              aria-label="Conversation mode"
            >
              {ASSISTANCE_CONVERSATION_MODES.map((mode) => (
                <option key={mode} value={mode}>
                  {MODE_LABELS[mode]}
                </option>
              ))}
            </select>
          </SettingsField>
        </div>

        <SettingsRow title="Answer length" description="How much detail each suggestion carries.">
          <SegmentedControl
            label="Response style"
            value={assistance.responseStyle}
            options={STYLE_OPTIONS}
            onChange={onStyleChange}
          />
        </SettingsRow>
      </SettingsSection>

      <SettingsSection
        id="settings-language"
        icon={Languages}
        tone="mint"
        title="Languages"
        description="Transcription, replies, and live translation."
      >
        <div className="cue-settings-row">
          <div className="grid grid-cols-2 gap-3">
            <SettingsField label="Transcription">
              <select
                value={assistance.inputLanguage}
                onChange={(event) => onInputLanguageChange(event.target.value)}
                aria-label="Transcription language"
              >
                {languageOptions(ASSISTANCE_INPUT_LANGUAGE_PRESETS)}
              </select>
            </SettingsField>
            <SettingsField label="Replies">
              <select
                value={assistance.outputLanguage}
                onChange={(event) => onLanguageChange(event.target.value)}
                aria-label="Response language"
              >
                {languageOptions(ASSISTANCE_LANGUAGE_PRESETS)}
              </select>
            </SettingsField>
          </div>
          <p className="text-[11px] leading-relaxed text-muted-foreground/80">
            Transcription changes apply on the next listen session; Automatic uses provider
            detection and never translates your speech. Reply language is independent, and per-turn
            instructions like “answer in English” override it for that reply only.
          </p>
        </div>

        <SettingsRow
          title="Language Barrier Assistance"
          htmlFor="settings-language-barrier"
          description="Translate finalized speech into your comprehension language and prepare suggested replies. Translations stay separate from the original transcript and never change your saved preferences."
          control={
            <Switch
              id="settings-language-barrier"
              checked={languageBarrier.enabled}
              onCheckedChange={onToggleLanguageBarrier}
              aria-label="Language Barrier Assistance"
            />
          }
        >
          {languageBarrier.enabled ? (
            <div className="cue-rise grid grid-cols-1 gap-3 rounded-xl border border-border bg-foreground/[0.03] p-3">
              <SettingsField label="Expect to hear">
                <select
                  value={languageBarrier.sourceLanguage}
                  onChange={(event) => onLanguageBarrierSourceChange(event.target.value)}
                  aria-label="Language barrier source language"
                >
                  {languageOptions(ASSISTANCE_INPUT_LANGUAGE_PRESETS)}
                </select>
              </SettingsField>
              <div className="grid grid-cols-2 gap-3">
                <SettingsField label="Understand in">
                  <select
                    value={languageBarrier.comprehensionLanguage}
                    onChange={(event) => onLanguageBarrierComprehensionChange(event.target.value)}
                    aria-label="Language barrier comprehension language"
                  >
                    {languageOptions(BARRIER_TARGET_LANGUAGES)}
                  </select>
                </SettingsField>
                <SettingsField label="Reply in">
                  <select
                    value={languageBarrier.replyLanguage}
                    onChange={(event) => onLanguageBarrierReplyChange(event.target.value)}
                    aria-label="Language barrier reply language"
                  >
                    {languageOptions(BARRIER_TARGET_LANGUAGES)}
                  </select>
                </SettingsField>
              </div>
            </div>
          ) : null}
        </SettingsRow>
      </SettingsSection>

      <SettingsSection
        id="settings-privacy"
        icon={ShieldCheck}
        tone="rose"
        title="Privacy"
        description="You decide what leaves this device."
      >
        {showPersonalizationDisclosure ? (
          <div className="cue-settings-row">
            <Alert role="alertdialog" aria-label="Profile personalization disclosure">
              <AlertTitle>Profile personalization disclosure</AlertTitle>
              <AlertDescription>
                Enabling this setting allows relevant facts from your professional profile to be
                sent to the configured AI model when generating answers. Microphone permission alone
                is not consent for this. Profile text is never logged by the app.
              </AlertDescription>
              <div className="mt-3 flex gap-2">
                <Button type="button" size="sm" onClick={onAcknowledgePersonalizationDisclosure}>
                  Acknowledge and enable
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={onCancelPersonalizationDisclosure}
                >
                  Not now
                </Button>
              </div>
            </Alert>
          </div>
        ) : null}

        <SettingsRow
          title="Use my profile to personalize answers"
          htmlFor="settings-profile-personalization"
          description="Off by default. When on, only relevant user-supplied profile facts may be included in answer requests. Edit your profile from the Profile menu."
          control={
            <Switch
              id="settings-profile-personalization"
              checked={personalizationEnabled}
              onCheckedChange={onTogglePersonalization}
              aria-label="Use my profile to personalize answers"
            />
          }
        />

        <ProductAnalyticsSettings />
      </SettingsSection>

      {children}
    </div>
  );
}
