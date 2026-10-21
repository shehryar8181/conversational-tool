import type { RealtimeClientSnapshot } from '@project/realtime/browser';
import { Alert, AlertDescription, AlertTitle, Button, Card, CardContent, Stack } from '@project/ui';

import { CueMark } from '../../../brand/cue-mark.js';
import { SignInForm } from '../../auth/components/sign-in-form.js';
import { ConversationHistoryPanel } from '../../conversation-history/components/conversation-history-panel.js';
import type { DesktopConversationHistoryApi } from '../../conversation-history/state/use-desktop-conversation-history.js';
import { ProfessionalProfilePanel } from '../../profile/components/professional-profile-panel.js';
import type { DesktopAPI } from '../../../../shared/types/desktop-api.js';
import type { ProfessionalProfileDraft } from '../../../../shared/types/professional-profile-types.js';
import type { ProfileSaveState } from '../../profile/state/use-desktop-professional-profile.js';
import { SettingsAbout } from '../../settings/components/settings-about.js';
import { SettingsPanel } from '../../settings/components/settings-panel.js';
import { UpdaterPanel } from '../../updater/components/updater-panel.js';
import type { DesktopAssistanceSnapshot } from '../../../../shared/types/assistance-types.js';
import type { DesktopUpdaterSnapshot } from '../../../../shared/types/updater-types.js';
import type { DesktopAudioSourceSnapshot } from '../../../../shared/types/audio-source-types.js';
import type { DesktopAuthSnapshot } from '../../../../shared/types/auth-types.js';
import type { DesktopScreenCaptureSnapshot } from '../../../../shared/types/screen-capture-types.js';
import type { DesktopScreenChangeSnapshot } from '../../../../shared/types/screen-change-types.js';
import type { DesktopConversationSessionSnapshot } from '../../../../shared/types/conversation-session-types.js';
import type { DesktopLanguageBarrierSnapshot } from '../../../../shared/types/language-barrier-types.js';
import type { DesktopScreenVisionSnapshot } from '../../../../shared/types/screen-vision-types.js';
import type { DesktopTranscriptionSnapshot } from '../../../../shared/types/transcription-types.js';
import type { AssistantShellState } from '../types/shell-state.js';
import { ConversationPanel } from './conversation-panel.js';

export interface AssistantContentProps {
  readonly api: DesktopAPI | null;
  readonly shellState: AssistantShellState;
  readonly authSnapshot: DesktopAuthSnapshot;
  readonly realtimeSnapshot: RealtimeClientSnapshot;
  readonly transcriptionSnapshot: DesktopTranscriptionSnapshot;
  readonly transcriptionStatusLabel: string;
  readonly assistanceSnapshot: DesktopAssistanceSnapshot;
  readonly assistanceStatusLabel: string;
  readonly assistanceShowDisclosure: boolean;
  readonly conversationSessionSnapshot: DesktopConversationSessionSnapshot;
  readonly conversationSessionStatusLabel: string;
  readonly conversationHistory: DesktopConversationHistoryApi;
  readonly audioSourceSnapshot: DesktopAudioSourceSnapshot;
  readonly audioSourceLabel: string;
  readonly screenCaptureSnapshot: DesktopScreenCaptureSnapshot;
  readonly screenChangeSnapshot: DesktopScreenChangeSnapshot;
  readonly screenChangeCanStart: boolean;
  readonly screenVisionSnapshot: DesktopScreenVisionSnapshot;
  readonly screenVisionCanUnderstand: boolean;
  readonly screenVisionCanScreenCode: boolean;
  readonly screenVisionCanScreenDebug: boolean;
  readonly screenVisionShowDisclosure: boolean;
  readonly screenVisionCodingInstruction: string;
  readonly screenVisionDebuggingInstruction: string;
  readonly liveScreenEnabled: boolean;
  readonly liveScreenStatusLabel: string;
  readonly updaterSnapshot: DesktopUpdaterSnapshot;
  readonly updaterBusy: boolean;
  readonly updaterActionMessage: string | null;
  readonly onUpdaterCheck: () => void;
  readonly onUpdaterDownload: () => void;
  readonly onUpdaterInstall: () => void;
  readonly activeView: 'assistant' | 'settings' | 'profile' | 'history';
  readonly profileDraft: ProfessionalProfileDraft;
  readonly profileDirty: boolean;
  readonly profileLoading: boolean;
  readonly profileSaveState: ProfileSaveState;
  readonly profileErrorMessage: string | null;
  readonly hasSavedProfile: boolean;
  readonly personalizationEnabled: boolean;
  readonly showPersonalizationDisclosure: boolean;
  readonly onSignIn: (input: {
    email: string;
    password: string;
  }) => ReturnType<NonNullable<Parameters<typeof SignInForm>[0]['onSubmit']>>;
  readonly onOpenExternal: Parameters<typeof SignInForm>[0]['onOpenExternal'];
  readonly onRetryAuth: () => void;
  readonly onStartListening: () => void;
  readonly onStopListening: () => void;
  readonly onClearTranscript: () => void;
  readonly onNewSession: () => void;
  readonly onRefreshAudioDevices: () => void;
  readonly onAudioSourceKindChange: Parameters<typeof SettingsPanel>[0]['onSourceKindChange'];
  readonly onMicrophoneDeviceChange: (deviceId: string) => void;
  readonly onApplicationSourceChange: (sourceId: string) => void;
  readonly onToggleAutomatic: (enabled: boolean) => void;
  readonly onAcknowledgeDisclosure: () => void;
  readonly onCancelDisclosure: () => void;
  readonly onTogglePersonalization: (enabled: boolean) => void;
  readonly onAcknowledgePersonalizationDisclosure: () => void;
  readonly onCancelPersonalizationDisclosure: () => void;
  readonly onProfileDraftChange: (patch: Partial<ProfessionalProfileDraft>) => void;
  readonly onProfileSave: () => void;
  readonly onProfileDiscard: () => void;
  readonly onProfileDelete: () => void;
  readonly onProfileReload: () => void;
  readonly onOpenAssistant: () => void;
  readonly onAssistanceModeChange: (mode: DesktopAssistanceSnapshot['conversationMode']) => void;
  readonly onAssistanceStyleChange: (style: DesktopAssistanceSnapshot['responseStyle']) => void;
  readonly onAssistanceLanguageChange: (language: string) => void;
  readonly onAssistanceInputLanguageChange: (language: string) => void;
  readonly onSuggestResponse: () => void;
  readonly onMeetingSummary?: () => void;
  readonly onMeetingActionItems?: () => void;
  readonly onClientClarifyRequirements?: () => void;
  readonly onClientFollowUpDraft?: () => void;
  readonly onCopySuggestion: () => void;
  readonly onDismissSuggestion: () => void;
  readonly onOpenScreenCapture: () => void;
  readonly onToggleLiveScreen: () => void;
  readonly onCancelScreenCapturePicker: () => void;
  readonly onSelectScreenCaptureSource: (sourceId: string) => void;
  readonly onCaptureScreen: () => void;
  readonly onRecaptureScreen: () => void;
  readonly onClearScreenCapture: () => void;
  readonly onStartScreenChangeMonitoring: () => void;
  readonly onStopScreenChangeMonitoring: () => void;
  readonly onUnderstandScreen: () => void;
  readonly onScreenCoding: () => void;
  readonly onScreenDebugging: () => void;
  readonly onScreenCodingInstructionChange: (value: string) => void;
  readonly onScreenDebuggingInstructionChange: (value: string) => void;
  readonly onAcknowledgeVisionDisclosure: () => void;
  readonly onCancelVisionDisclosure: () => void;
  readonly languageBarrierSnapshot: DesktopLanguageBarrierSnapshot;
  readonly onToggleLanguageBarrier: (enabled: boolean) => void;
  readonly onLanguageBarrierSourceChange: (language: string) => void;
  readonly onLanguageBarrierComprehensionChange: (language: string) => void;
  readonly onLanguageBarrierReplyChange: (language: string) => void;
  readonly onLanguageBarrierPause: () => void;
  readonly onLanguageBarrierResume: () => void;
  readonly onLanguageBarrierStop: () => void;
  readonly onLanguageBarrierTranslateLatest: () => void;
  readonly onLanguageBarrierRetry: (segmentId: string) => void;
  readonly onLanguageBarrierSuggestReply: (instruction: string, segmentId?: string | null) => void;
  readonly onLanguageBarrierClearSuggestedReply: () => void;
  readonly onLanguageBarrierCopyText: (text: string) => void;
}

export function AssistantContent({
  api,
  shellState,
  authSnapshot,
  realtimeSnapshot,
  transcriptionSnapshot,
  transcriptionStatusLabel,
  assistanceSnapshot,
  assistanceStatusLabel,
  assistanceShowDisclosure,
  conversationSessionSnapshot,
  conversationSessionStatusLabel,
  conversationHistory,
  audioSourceSnapshot,
  audioSourceLabel,
  screenCaptureSnapshot,
  screenChangeSnapshot,
  screenChangeCanStart,
  screenVisionSnapshot,
  screenVisionCanUnderstand,
  screenVisionCanScreenCode,
  screenVisionCanScreenDebug,
  screenVisionShowDisclosure,
  screenVisionCodingInstruction,
  screenVisionDebuggingInstruction,
  liveScreenEnabled,
  liveScreenStatusLabel,
  updaterSnapshot,
  updaterBusy,
  updaterActionMessage,
  onUpdaterCheck,
  onUpdaterDownload,
  onUpdaterInstall,
  activeView,
  profileDraft,
  profileDirty,
  profileLoading,
  profileSaveState,
  profileErrorMessage,
  hasSavedProfile,
  personalizationEnabled,
  showPersonalizationDisclosure,
  onSignIn,
  onOpenExternal,
  onRetryAuth,
  onStartListening,
  onStopListening,
  onClearTranscript,
  onNewSession,
  onRefreshAudioDevices,
  onAudioSourceKindChange,
  onMicrophoneDeviceChange,
  onApplicationSourceChange,
  onToggleAutomatic,
  onAcknowledgeDisclosure,
  onCancelDisclosure,
  onTogglePersonalization,
  onAcknowledgePersonalizationDisclosure,
  onCancelPersonalizationDisclosure,
  onProfileDraftChange,
  onProfileSave,
  onProfileDiscard,
  onProfileDelete,
  onProfileReload,
  onOpenAssistant,
  onAssistanceModeChange,
  onAssistanceStyleChange,
  onAssistanceLanguageChange,
  onAssistanceInputLanguageChange,
  onSuggestResponse,
  onMeetingSummary,
  onMeetingActionItems,
  onClientClarifyRequirements,
  onClientFollowUpDraft,
  onCopySuggestion,
  onDismissSuggestion,
  onOpenScreenCapture,
  onToggleLiveScreen,
  onCancelScreenCapturePicker,
  onSelectScreenCaptureSource,
  onCaptureScreen,
  onRecaptureScreen,
  onClearScreenCapture,
  onStartScreenChangeMonitoring,
  onStopScreenChangeMonitoring,
  onUnderstandScreen,
  onScreenCoding,
  onScreenDebugging,
  onScreenCodingInstructionChange,
  onScreenDebuggingInstructionChange,
  onAcknowledgeVisionDisclosure,
  onCancelVisionDisclosure,
  languageBarrierSnapshot,
  onToggleLanguageBarrier,
  onLanguageBarrierSourceChange,
  onLanguageBarrierComprehensionChange,
  onLanguageBarrierReplyChange,
  onLanguageBarrierPause,
  onLanguageBarrierResume,
  onLanguageBarrierStop,
  onLanguageBarrierTranslateLatest,
  onLanguageBarrierRetry,
  onLanguageBarrierSuggestReply,
  onLanguageBarrierClearSuggestedReply,
  onLanguageBarrierCopyText,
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
        <div className="cue-rise flex flex-1 flex-col items-center justify-center gap-5">
          <div className="cue-halo cue-float">
            <CueMark className="size-16" />
          </div>
          <div className="flex flex-col items-center gap-2">
            <p className="text-sm font-medium text-foreground" role="status">
              Checking your session…
            </p>
            <div className="flex w-32 flex-col gap-1.5" aria-hidden="true">
              <div className="cue-shimmer h-1" />
            </div>
          </div>
        </div>
      ) : null}

      {authSnapshot.phase === 'error' ? (
        <Card className="cue-rise">
          <CardContent className="py-2">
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
        <div className="-mx-3 overflow-auto px-3">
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
                  conversationSessionSnapshot={conversationSessionSnapshot}
                  conversationSessionStatusLabel={conversationSessionStatusLabel}
                  audioSourceLabel={audioSourceLabel}
                  screenCaptureSnapshot={screenCaptureSnapshot}
                  screenChangeSnapshot={screenChangeSnapshot}
                  screenChangeCanStart={screenChangeCanStart}
                  screenVisionSnapshot={screenVisionSnapshot}
                  screenVisionCanUnderstand={screenVisionCanUnderstand}
                  screenVisionCanScreenCode={screenVisionCanScreenCode}
                  screenVisionCanScreenDebug={screenVisionCanScreenDebug}
                  screenVisionShowDisclosure={screenVisionShowDisclosure}
                  screenVisionCodingInstruction={screenVisionCodingInstruction}
                  screenVisionDebuggingInstruction={screenVisionDebuggingInstruction}
                  liveScreenEnabled={liveScreenEnabled}
                  liveScreenStatusLabel={liveScreenStatusLabel}
                  busy={
                    assistanceSnapshot.phase === 'evaluating' ||
                    assistanceSnapshot.phase === 'generating' ||
                    screenVisionSnapshot.phase === 'analyzing'
                  }
                  onStart={onStartListening}
                  onStop={onStopListening}
                  onClear={() => {
                    onClearTranscript();
                    onDismissSuggestion();
                    onStopScreenChangeMonitoring();
                  }}
                  onNewSession={onNewSession}
                  onSuggest={onSuggestResponse}
                  onMeetingSummary={onMeetingSummary}
                  onMeetingActionItems={onMeetingActionItems}
                  onClientClarifyRequirements={onClientClarifyRequirements}
                  onClientFollowUpDraft={onClientFollowUpDraft}
                  onCopy={onCopySuggestion}
                  onOpenScreenCapture={onOpenScreenCapture}
                  onToggleLiveScreen={onToggleLiveScreen}
                  onCancelScreenCapturePicker={onCancelScreenCapturePicker}
                  onSelectScreenCaptureSource={onSelectScreenCaptureSource}
                  onCaptureScreen={onCaptureScreen}
                  onRecaptureScreen={onRecaptureScreen}
                  onClearScreenCapture={onClearScreenCapture}
                  onStartScreenChangeMonitoring={onStartScreenChangeMonitoring}
                  onStopScreenChangeMonitoring={onStopScreenChangeMonitoring}
                  onUnderstandScreen={onUnderstandScreen}
                  onScreenCoding={onScreenCoding}
                  onScreenDebugging={onScreenDebugging}
                  onScreenCodingInstructionChange={onScreenCodingInstructionChange}
                  onScreenDebuggingInstructionChange={onScreenDebuggingInstructionChange}
                  onAcknowledgeVisionDisclosure={onAcknowledgeVisionDisclosure}
                  onCancelVisionDisclosure={onCancelVisionDisclosure}
                  languageBarrierSnapshot={languageBarrierSnapshot}
                  onLanguageBarrierPause={onLanguageBarrierPause}
                  onLanguageBarrierResume={onLanguageBarrierResume}
                  onLanguageBarrierStop={onLanguageBarrierStop}
                  onLanguageBarrierSourceChange={onLanguageBarrierSourceChange}
                  onLanguageBarrierComprehensionChange={onLanguageBarrierComprehensionChange}
                  onLanguageBarrierReplyChange={onLanguageBarrierReplyChange}
                  onLanguageBarrierTranslateLatest={onLanguageBarrierTranslateLatest}
                  onLanguageBarrierRetry={onLanguageBarrierRetry}
                  onLanguageBarrierSuggestReply={onLanguageBarrierSuggestReply}
                  onLanguageBarrierClearSuggestedReply={onLanguageBarrierClearSuggestedReply}
                  onLanguageBarrierCopyText={onLanguageBarrierCopyText}
                />
              ) : activeView === 'history' ? (
                <ConversationHistoryPanel history={conversationHistory} onBack={onOpenAssistant} />
              ) : activeView === 'profile' ? (
                <ProfessionalProfilePanel
                  user={authSnapshot.user}
                  api={api}
                  authenticated={
                    authSnapshot.phase === 'authenticated' || authSnapshot.phase === 'signing-out'
                  }
                  draft={profileDraft}
                  dirty={profileDirty}
                  loading={profileLoading}
                  saveState={profileSaveState}
                  errorMessage={profileErrorMessage}
                  hasSavedProfile={hasSavedProfile}
                  onChange={onProfileDraftChange}
                  onSave={onProfileSave}
                  onDiscard={onProfileDiscard}
                  onDelete={onProfileDelete}
                  onReloadProfile={onProfileReload}
                  onBack={onOpenAssistant}
                />
              ) : (
                <div className="cue-rise -mx-3 min-h-0 flex-1 overflow-auto px-3">
                  <SettingsPanel
                    assistance={assistanceSnapshot}
                    audio={audioSourceSnapshot}
                    recording={recording}
                    showDisclosure={assistanceShowDisclosure}
                    personalizationEnabled={personalizationEnabled}
                    showPersonalizationDisclosure={showPersonalizationDisclosure}
                    onRefreshDevices={onRefreshAudioDevices}
                    onSourceKindChange={onAudioSourceKindChange}
                    onMicrophoneDeviceChange={onMicrophoneDeviceChange}
                    onApplicationSourceChange={onApplicationSourceChange}
                    onToggleAutomatic={onToggleAutomatic}
                    onAcknowledgeDisclosure={onAcknowledgeDisclosure}
                    onCancelDisclosure={onCancelDisclosure}
                    onTogglePersonalization={onTogglePersonalization}
                    onAcknowledgePersonalizationDisclosure={onAcknowledgePersonalizationDisclosure}
                    onCancelPersonalizationDisclosure={onCancelPersonalizationDisclosure}
                    onModeChange={onAssistanceModeChange}
                    onStyleChange={onAssistanceStyleChange}
                    onLanguageChange={onAssistanceLanguageChange}
                    onInputLanguageChange={onAssistanceInputLanguageChange}
                    languageBarrier={languageBarrierSnapshot}
                    onToggleLanguageBarrier={onToggleLanguageBarrier}
                    onLanguageBarrierSourceChange={onLanguageBarrierSourceChange}
                    onLanguageBarrierComprehensionChange={onLanguageBarrierComprehensionChange}
                    onLanguageBarrierReplyChange={onLanguageBarrierReplyChange}
                  >
                    <UpdaterPanel
                      snapshot={updaterSnapshot}
                      busy={updaterBusy}
                      actionMessage={updaterActionMessage}
                      onCheck={onUpdaterCheck}
                      onDownload={onUpdaterDownload}
                      onInstall={onUpdaterInstall}
                    />
                    <SettingsAbout version={updaterSnapshot.currentVersion} />
                  </SettingsPanel>
                </div>
              )}
            </>
          )
        : null}
    </main>
  );
}
