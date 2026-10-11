import type { RealtimeClientSnapshot } from '@project/realtime/browser';
import { Alert, AlertDescription, AlertTitle, Button, Card, CardContent, Stack } from '@project/ui';

import { SignInForm } from '../../auth/components/sign-in-form.js';
import { SettingsPanel } from '../../settings/components/settings-panel.js';
import type { DesktopAssistanceSnapshot } from '../../../../shared/types/assistance-types.js';
import type { DesktopAudioSourceSnapshot } from '../../../../shared/types/audio-source-types.js';
import type { DesktopAuthSnapshot } from '../../../../shared/types/auth-types.js';
import type { DesktopTranscriptionSnapshot } from '../../../../shared/types/transcription-types.js';
import type { AssistantShellState } from '../types/shell-state.js';
import { ConversationPanel } from './conversation-panel.js';

export interface AssistantContentProps {
  readonly shellState: AssistantShellState;
  readonly authSnapshot: DesktopAuthSnapshot;
  readonly realtimeSnapshot: RealtimeClientSnapshot;
  readonly transcriptionSnapshot: DesktopTranscriptionSnapshot;
  readonly transcriptionStatusLabel: string;
  readonly assistanceSnapshot: DesktopAssistanceSnapshot;
  readonly assistanceStatusLabel: string;
  readonly assistanceShowDisclosure: boolean;
  readonly audioSourceSnapshot: DesktopAudioSourceSnapshot;
  readonly audioSourceLabel: string;
  readonly activeView: 'assistant' | 'settings';
  readonly onSignIn: (input: {
    email: string;
    password: string;
  }) => ReturnType<NonNullable<Parameters<typeof SignInForm>[0]['onSubmit']>>;
  readonly onOpenExternal: Parameters<typeof SignInForm>[0]['onOpenExternal'];
  readonly onRetryAuth: () => void;
  readonly onStartListening: () => void;
  readonly onStopListening: () => void;
  readonly onClearTranscript: () => void;
  readonly onRefreshAudioDevices: () => void;
  readonly onAudioSourceKindChange: Parameters<typeof SettingsPanel>[0]['onSourceKindChange'];
  readonly onMicrophoneDeviceChange: (deviceId: string) => void;
  readonly onApplicationSourceChange: (sourceId: string) => void;
  readonly onToggleAutomatic: (enabled: boolean) => void;
  readonly onAcknowledgeDisclosure: () => void;
  readonly onCancelDisclosure: () => void;
  readonly onAssistanceModeChange: (mode: DesktopAssistanceSnapshot['conversationMode']) => void;
  readonly onAssistanceStyleChange: (style: DesktopAssistanceSnapshot['responseStyle']) => void;
  readonly onAssistanceLanguageChange: (language: string) => void;
  readonly onSuggestResponse: () => void;
  readonly onCopySuggestion: () => void;
  readonly onDismissSuggestion: () => void;
}

export function AssistantContent({
  shellState,
  authSnapshot,
  realtimeSnapshot,
  transcriptionSnapshot,
  transcriptionStatusLabel,
  assistanceSnapshot,
  assistanceStatusLabel,
  assistanceShowDisclosure,
  audioSourceSnapshot,
  audioSourceLabel,
  activeView,
  onSignIn,
  onOpenExternal,
  onRetryAuth,
  onStartListening,
  onStopListening,
  onClearTranscript,
  onRefreshAudioDevices,
  onAudioSourceKindChange,
  onMicrophoneDeviceChange,
  onApplicationSourceChange,
  onToggleAutomatic,
  onAcknowledgeDisclosure,
  onCancelDisclosure,
  onAssistanceModeChange,
  onAssistanceStyleChange,
  onAssistanceLanguageChange,
  onSuggestResponse,
  onCopySuggestion,
  onDismissSuggestion,
}: AssistantContentProps) {
  const recording =
    transcriptionSnapshot.recording ||
    transcriptionSnapshot.streamPhase === 'starting' ||
    transcriptionSnapshot.streamPhase === 'ready';

  return (
    <main className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden p-3">
      {shellState.errorMessage ? (
        <Alert variant="destructive" role="alert">
          <AlertTitle>Window operation issue</AlertTitle>
          <AlertDescription>{shellState.errorMessage}</AlertDescription>
        </Alert>
      ) : null}

      {authSnapshot.phase === 'initializing' ? (
        <Card>
          <CardContent className="py-8">
            <p className="text-center text-sm text-muted-foreground" role="status">
              Checking your session…
            </p>
          </CardContent>
        </Card>
      ) : null}

      {authSnapshot.phase === 'error' ? (
        <Card>
          <CardContent className="py-6">
            <Stack gap="md">
              <Alert variant="destructive" role="alert">
                <AlertTitle>Connection issue</AlertTitle>
                <AlertDescription>
                  {authSnapshot.errorMessage ??
                    'Unable to reach the authentication service. Your session was not cleared.'}
                </AlertDescription>
              </Alert>
              <Button type="button" variant="outline" onClick={onRetryAuth}>
                Try again
              </Button>
            </Stack>
          </CardContent>
        </Card>
      ) : null}

      {authSnapshot.phase === 'signed-out' || authSnapshot.phase === 'authenticating' ? (
        <div className="overflow-auto">
          <SignInForm
            pending={authSnapshot.phase === 'authenticating'}
            errorMessage={authSnapshot.errorMessage}
            onSubmit={onSignIn}
            onOpenExternal={onOpenExternal}
          />
        </div>
      ) : null}

      {authSnapshot.phase === 'authenticated' || authSnapshot.phase === 'signing-out'
        ? authSnapshot.user && (
            <>
              {activeView === 'settings' && recording ? (
                <Alert role="status">
                  <AlertTitle>Listening with {audioSourceLabel}</AlertTitle>
                  <AlertDescription className="flex flex-wrap items-center gap-2">
                    <span>Capture continues while you change preferences.</span>
                    <Button type="button" size="sm" variant="outline" onClick={onStopListening}>
                      Stop listening
                    </Button>
                  </AlertDescription>
                </Alert>
              ) : null}

              {activeView === 'assistant' ? (
                <ConversationPanel
                  realtimeSnapshot={realtimeSnapshot}
                  transcription={transcriptionSnapshot}
                  assistance={assistanceSnapshot}
                  transcriptionStatusLabel={transcriptionStatusLabel}
                  assistanceStatusLabel={assistanceStatusLabel}
                  audioSourceLabel={audioSourceLabel}
                  busy={
                    assistanceSnapshot.phase === 'evaluating' ||
                    assistanceSnapshot.phase === 'generating'
                  }
                  onStart={onStartListening}
                  onStop={onStopListening}
                  onClear={() => {
                    onClearTranscript();
                    onDismissSuggestion();
                  }}
                  onSuggest={onSuggestResponse}
                  onCopy={onCopySuggestion}
                />
              ) : (
                <div className="min-h-0 flex-1 overflow-auto">
                  <SettingsPanel
                    assistance={assistanceSnapshot}
                    audio={audioSourceSnapshot}
                    recording={recording}
                    showDisclosure={assistanceShowDisclosure}
                    onRefreshDevices={onRefreshAudioDevices}
                    onSourceKindChange={onAudioSourceKindChange}
                    onMicrophoneDeviceChange={onMicrophoneDeviceChange}
                    onApplicationSourceChange={onApplicationSourceChange}
                    onToggleAutomatic={onToggleAutomatic}
                    onAcknowledgeDisclosure={onAcknowledgeDisclosure}
                    onCancelDisclosure={onCancelDisclosure}
                    onModeChange={onAssistanceModeChange}
                    onStyleChange={onAssistanceStyleChange}
                    onLanguageChange={onAssistanceLanguageChange}
                  />
                </div>
              )}
            </>
          )
        : null}
    </main>
  );
}
