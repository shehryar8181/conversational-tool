import type { RealtimeClientSnapshot } from '@project/realtime/browser';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Card,
  CardContent,
  Stack,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@project/ui';

import { LiveAssistancePanel } from '../../assistance/components/live-assistance-panel.js';
import { AuthenticatedSessionPanel } from '../../auth/components/authenticated-session-panel.js';
import { SignInForm } from '../../auth/components/sign-in-form.js';
import { SettingsPanel } from '../../settings/components/settings-panel.js';
import { LiveTranscriptionPanel } from '../../transcription/components/live-transcription-panel.js';
import type { DesktopAssistanceSnapshot } from '../../../../shared/types/assistance-types.js';
import type { DesktopAudioSourceSnapshot } from '../../../../shared/types/audio-source-types.js';
import type { DesktopAuthSnapshot } from '../../../../shared/types/auth-types.js';
import type { DesktopTranscriptionSnapshot } from '../../../../shared/types/transcription-types.js';
import type { AssistantShellState } from '../types/shell-state.js';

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
  readonly onActiveViewChange: (view: 'assistant' | 'settings') => void;
  readonly onSignIn: (input: {
    email: string;
    password: string;
  }) => ReturnType<NonNullable<Parameters<typeof SignInForm>[0]['onSubmit']>>;
  readonly onSignOut: () => void;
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
  onActiveViewChange,
  onSignIn,
  onSignOut,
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
  return (
    <main className="flex flex-1 flex-col gap-3 overflow-auto p-3">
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
        <SignInForm
          pending={authSnapshot.phase === 'authenticating'}
          errorMessage={authSnapshot.errorMessage}
          onSubmit={onSignIn}
          onOpenExternal={onOpenExternal}
        />
      ) : null}

      {authSnapshot.phase === 'authenticated' || authSnapshot.phase === 'signing-out'
        ? authSnapshot.user && (
            <>
              <AuthenticatedSessionPanel
                user={authSnapshot.user}
                signingOut={authSnapshot.phase === 'signing-out'}
                errorMessage={authSnapshot.errorMessage}
                realtimeSnapshot={realtimeSnapshot}
                onSignOut={onSignOut}
              />
              <Tabs
                value={activeView}
                onValueChange={(value) =>
                  onActiveViewChange(value === 'settings' ? 'settings' : 'assistant')
                }
                className="gap-3"
              >
                <TabsList aria-label="Desktop views">
                  <TabsTrigger value="assistant">Assistant</TabsTrigger>
                  <TabsTrigger value="settings">Settings</TabsTrigger>
                </TabsList>
                <TabsContent value="assistant" className="mt-0">
                  <Stack gap="md">
                    <LiveTranscriptionPanel
                      realtimeSnapshot={realtimeSnapshot}
                      transcription={transcriptionSnapshot}
                      statusLabel={transcriptionStatusLabel}
                      onStart={onStartListening}
                      onStop={onStopListening}
                      onClear={onClearTranscript}
                    />
                    <LiveAssistancePanel
                      assistance={assistanceSnapshot}
                      transcription={transcriptionSnapshot}
                      statusLabel={assistanceStatusLabel}
                      audioSourceLabel={audioSourceLabel}
                      busy={
                        assistanceSnapshot.phase === 'evaluating' ||
                        assistanceSnapshot.phase === 'generating'
                      }
                      onSuggest={onSuggestResponse}
                      onCopy={onCopySuggestion}
                      onDismiss={onDismissSuggestion}
                    />
                  </Stack>
                </TabsContent>
                <TabsContent value="settings" className="mt-0">
                  <SettingsPanel
                    assistance={assistanceSnapshot}
                    audio={audioSourceSnapshot}
                    recording={
                      transcriptionSnapshot.recording ||
                      transcriptionSnapshot.streamPhase === 'starting' ||
                      transcriptionSnapshot.streamPhase === 'ready'
                    }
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
                </TabsContent>
              </Tabs>
            </>
          )
        : null}

      {shellState.windowState && authSnapshot.phase !== 'initializing' ? (
        <Card>
          <CardContent className="py-3">
            <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-muted-foreground">
              <div>
                <dt className="font-medium text-foreground">Always on top</dt>
                <dd>{shellState.windowState.isAlwaysOnTop ? 'On' : 'Off'}</dd>
              </div>
              <div>
                <dt className="font-medium text-foreground">Size</dt>
                <dd>
                  {shellState.windowState.width}×{shellState.windowState.height}
                </dd>
              </div>
            </dl>
          </CardContent>
        </Card>
      ) : null}
    </main>
  );
}
