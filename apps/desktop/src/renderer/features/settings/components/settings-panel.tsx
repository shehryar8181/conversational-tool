import {
  ASSISTANCE_CONVERSATION_MODES,
  ASSISTANCE_INPUT_LANGUAGE_PRESETS,
  ASSISTANCE_LANGUAGE_PRESETS,
  ASSISTANCE_RESPONSE_STYLES,
} from '@project/realtime/browser';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Label,
  Stack,
  Switch,
} from '@project/ui';

import type { DesktopAssistanceSnapshot } from '../../../../shared/types/assistance-types.js';
import type {
  AudioSourceKind,
  DesktopAudioSourceSnapshot,
} from '../../../../shared/types/audio-source-types.js';
import type { DesktopLanguageBarrierSnapshot } from '../../../../shared/types/language-barrier-types.js';
import { ProductAnalyticsSettings } from '../../product-analytics/components/product-analytics-settings.js';

const MODE_LABELS: Record<(typeof ASSISTANCE_CONVERSATION_MODES)[number], string> = {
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

const STYLE_LABELS: Record<(typeof ASSISTANCE_RESPONSE_STYLES)[number], string> = {
  concise: 'Concise',
  balanced: 'Balanced',
  detailed: 'Detailed',
};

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
}: SettingsPanelProps) {
  return (
    <Stack gap="md">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Audio input</CardTitle>
          <CardDescription>
            Choose what the assistant listens to. Opening Settings never starts capture. Stop
            listening before changing source while a session is active.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Stack gap="md">
            {recording ? (
              <Alert role="status">
                <AlertTitle>Recording in progress</AlertTitle>
                <AlertDescription>
                  Stop listening in the Assistant view before switching audio sources.
                </AlertDescription>
              </Alert>
            ) : null}

            <label className="flex flex-col gap-1 text-xs">
              <span className="font-medium text-foreground">Source type</span>
              <select
                className="rounded-md border bg-background px-2 py-1.5 text-sm"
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
            </label>

            {audio.kind === 'microphone' ? (
              <label className="flex flex-col gap-1 text-xs">
                <span className="font-medium text-foreground">Microphone device</span>
                <select
                  className="rounded-md border bg-background px-2 py-1.5 text-sm"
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
              </label>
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
                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-medium text-foreground">Visible applications</span>
                  <select
                    className="rounded-md border bg-background px-2 py-1.5 text-sm"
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
                </label>
              </>
            ) : null}

            {audio.errorMessage ? (
              <p className="text-sm text-destructive" role="alert">
                {audio.errorMessage}
              </p>
            ) : null}

            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onRefreshDevices}
              disabled={recording}
            >
              Refresh devices
            </Button>
          </Stack>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">AI answer behavior</CardTitle>
          <CardDescription>
            Preferences apply to manual and automatic suggestions. Automatic answers are on by
            default for new installations after you acknowledge AI processing.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Stack gap="md">
            {showDisclosure ? (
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
            ) : null}

            <div className="flex items-center justify-between gap-3">
              <div>
                <Label htmlFor="settings-assistance-auto">Automatic answers</Label>
                <p className="text-xs text-muted-foreground">
                  On by default. Uses finalized turns only. You can turn this off anytime. Settings
                  sync after you start listening.
                  {assistance.disclosureAcknowledged
                    ? ' Disclosure acknowledged.'
                    : ' Disclosure required before AI processing starts.'}
                </p>
              </div>
              <Switch
                id="settings-assistance-auto"
                checked={assistance.automaticEnabled}
                onCheckedChange={onToggleAutomatic}
                aria-label="Automatic answers"
              />
            </div>

            {showPersonalizationDisclosure ? (
              <Alert role="alertdialog" aria-label="Profile personalization disclosure">
                <AlertTitle>Profile personalization disclosure</AlertTitle>
                <AlertDescription>
                  Enabling this setting allows relevant facts from your professional profile to be
                  sent to the configured AI model when generating answers. Microphone permission
                  alone is not consent for this. Profile text is never logged by the app.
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
            ) : null}

            <div className="flex items-center justify-between gap-3">
              <div>
                <Label htmlFor="settings-profile-personalization">
                  Use my profile to personalize answers
                </Label>
                <p className="text-xs text-muted-foreground">
                  Off by default. When on, only relevant user-supplied profile facts may be included
                  in answer requests. Edit your profile from the Profile menu.
                </p>
              </div>
              <Switch
                id="settings-profile-personalization"
                checked={personalizationEnabled}
                onCheckedChange={onTogglePersonalization}
                aria-label="Use my profile to personalize answers"
              />
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <label className="flex flex-col gap-1 text-xs">
                <span className="font-medium text-foreground">Mode</span>
                <select
                  className="rounded-md border bg-background px-2 py-1.5 text-sm"
                  value={assistance.conversationMode}
                  onChange={(event) =>
                    onModeChange(
                      event.target.value as DesktopAssistanceSnapshot['conversationMode'],
                    )
                  }
                  aria-label="Conversation mode"
                >
                  {ASSISTANCE_CONVERSATION_MODES.map((mode) => (
                    <option key={mode} value={mode}>
                      {MODE_LABELS[mode]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-xs">
                <span className="font-medium text-foreground">Style</span>
                <select
                  className="rounded-md border bg-background px-2 py-1.5 text-sm"
                  value={assistance.responseStyle}
                  onChange={(event) =>
                    onStyleChange(event.target.value as DesktopAssistanceSnapshot['responseStyle'])
                  }
                  aria-label="Response style"
                >
                  {ASSISTANCE_RESPONSE_STYLES.map((style) => (
                    <option key={style} value={style}>
                      {STYLE_LABELS[style]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-xs">
                <span className="font-medium text-foreground">Transcription language</span>
                <select
                  className="rounded-md border bg-background px-2 py-1.5 text-sm"
                  value={assistance.inputLanguage}
                  onChange={(event) => onInputLanguageChange(event.target.value)}
                  aria-label="Transcription language"
                >
                  {ASSISTANCE_INPUT_LANGUAGE_PRESETS.map((language) => (
                    <option key={language} value={language}>
                      {LANGUAGE_LABELS[language] ?? language}
                    </option>
                  ))}
                </select>
                <span className="text-[11px] text-muted-foreground">
                  Applies on the next listen session. Automatic uses provider detection when
                  available; it does not translate your speech.
                </span>
              </label>
              <label className="flex flex-col gap-1 text-xs">
                <span className="font-medium text-foreground">Reply language</span>
                <select
                  className="rounded-md border bg-background px-2 py-1.5 text-sm"
                  value={assistance.outputLanguage}
                  onChange={(event) => onLanguageChange(event.target.value)}
                  aria-label="Response language"
                >
                  {ASSISTANCE_LANGUAGE_PRESETS.map((language) => (
                    <option key={language} value={language}>
                      {LANGUAGE_LABELS[language] ?? language}
                    </option>
                  ))}
                </select>
                <span className="text-[11px] text-muted-foreground">
                  Independent of transcription language. Per-turn instructions like “answer in
                  English” override this for that reply only.
                </span>
              </label>
            </div>

            <div className="flex items-start justify-between gap-3 rounded-md border px-3 py-2">
              <div className="space-y-1">
                <Label htmlFor="settings-language-barrier" className="text-sm font-medium">
                  Language Barrier Assistance
                </Label>
                <p className="text-[11px] text-muted-foreground">
                  Translate finalized speech into your comprehension language and prepare suggested
                  replies. Does not change your conversation mode or overwrite saved reply-language
                  preferences. Translations stay separate from the original transcript.
                </p>
              </div>
              <Switch
                id="settings-language-barrier"
                checked={languageBarrier.enabled}
                onCheckedChange={onToggleLanguageBarrier}
                aria-label="Language Barrier Assistance"
              />
            </div>

            {languageBarrier.enabled ? (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-medium text-foreground">Expect to hear</span>
                  <select
                    className="rounded-md border bg-background px-2 py-1.5 text-sm"
                    value={languageBarrier.sourceLanguage}
                    onChange={(event) => onLanguageBarrierSourceChange(event.target.value)}
                    aria-label="Language barrier source language"
                  >
                    {ASSISTANCE_INPUT_LANGUAGE_PRESETS.map((language) => (
                      <option key={language} value={language}>
                        {LANGUAGE_LABELS[language] ?? language}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-medium text-foreground">Understand in</span>
                  <select
                    className="rounded-md border bg-background px-2 py-1.5 text-sm"
                    value={languageBarrier.comprehensionLanguage}
                    onChange={(event) => onLanguageBarrierComprehensionChange(event.target.value)}
                    aria-label="Language barrier comprehension language"
                  >
                    {ASSISTANCE_LANGUAGE_PRESETS.filter((language) => language !== 'same').map(
                      (language) => (
                        <option key={language} value={language}>
                          {LANGUAGE_LABELS[language] ?? language}
                        </option>
                      ),
                    )}
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-xs">
                  <span className="font-medium text-foreground">Reply in</span>
                  <select
                    className="rounded-md border bg-background px-2 py-1.5 text-sm"
                    value={languageBarrier.replyLanguage}
                    onChange={(event) => onLanguageBarrierReplyChange(event.target.value)}
                    aria-label="Language barrier reply language"
                  >
                    {ASSISTANCE_LANGUAGE_PRESETS.filter((language) => language !== 'same').map(
                      (language) => (
                        <option key={language} value={language}>
                          {LANGUAGE_LABELS[language] ?? language}
                        </option>
                      ),
                    )}
                  </select>
                </label>
              </div>
            ) : null}
          </Stack>
        </CardContent>
      </Card>

      <ProductAnalyticsSettings />
    </Stack>
  );
}
