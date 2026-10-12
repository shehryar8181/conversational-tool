import { useRef, useState } from 'react';

import { getDesktopApi } from '../../../hooks/use-desktop-api.js';
import { useDesktopAssistance } from '../../assistance/state/use-desktop-assistance.js';
import { useDesktopAuth } from '../../auth/state/use-desktop-auth.js';
import { useDesktopConversationSession } from '../../conversation-session/state/use-desktop-conversation-session.js';
import { useDesktopProfessionalProfile } from '../../profile/state/use-desktop-professional-profile.js';
import { useDesktopRealtime } from '../../realtime/state/use-desktop-realtime.js';
import { useDesktopScreenCapture } from '../../screen-capture/state/use-desktop-screen-capture.js';
import { useDesktopScreenChange } from '../../screen-change/state/use-desktop-screen-change.js';
import { useDesktopScreenVision } from '../../screen-vision/state/use-desktop-screen-vision.js';
import { useDesktopAudioSource } from '../../settings/state/use-desktop-audio-source.js';
import { useDesktopTranscription } from '../../transcription/state/use-desktop-transcription.js';
import { useAssistantShell } from '../state/use-assistant-shell.js';
import { AssistantContent } from './assistant-content.js';
import { AssistantHeader } from './assistant-header.js';

function resolveMonitorSourceId(capture: {
  readonly selectedSourceId: string | null;
  readonly capture: { readonly sourceId: string } | null;
}): string | null {
  return capture.selectedSourceId ?? capture.capture?.sourceId ?? null;
}

export function AssistantShell() {
  const api = getDesktopApi();
  const { state, minimize, close, toggleAlwaysOnTop } = useAssistantShell();
  const { snapshot, signIn, signOut, openExternalPath, retryInitialization } = useDesktopAuth();
  const { snapshot: realtimeSnapshot } = useDesktopRealtime();
  const authenticated =
    Boolean(api) && (snapshot.phase === 'authenticated' || snapshot.phase === 'signing-out');
  const audioSource = useDesktopAudioSource({ api, authenticated });
  const transcription = useDesktopTranscription({
    api,
    authenticated,
    realtimeSnapshot,
    audioSource: audioSource.snapshot,
  });

  const conversationSessionGenerationRef = useRef(1);
  const assistance = useDesktopAssistance({
    api,
    authenticated,
    realtimeSnapshot,
    transcriptionSnapshot: transcription.snapshot,
    getConversationSessionGeneration: () => conversationSessionGenerationRef.current,
  });
  const professionalProfile = useDesktopProfessionalProfile({ api, authenticated });
  const screenCapture = useDesktopScreenCapture({ api, authenticated });
  const screenChange = useDesktopScreenChange({
    api,
    authenticated,
    selectedSourceId: resolveMonitorSourceId(screenCapture.snapshot),
  });

  // Recreated each render; useDesktopConversationSession keeps a ref to the latest handlers.
  const conversationCleanup = {
    stopListening: () => {
      void transcription.stopListening();
    },
    clearTranscript: transcription.clearTranscript,
    clearAssistanceContext: assistance.clearConversationContext,
    bindAssistanceSessionGeneration: (generation: number) => {
      conversationSessionGenerationRef.current = generation;
      assistance.bindConversationSessionGeneration(generation);
    },
    stopScreenChangeMonitoring: () => {
      void screenChange.stopMonitoring();
    },
    clearScreenCapture: screenCapture.clearCapture,
  };

  const conversationSession = useDesktopConversationSession({
    authenticated,
    cleanup: conversationCleanup,
  });
  conversationSessionGenerationRef.current = conversationSession.snapshot.sessionGeneration;

  const screenVision = useDesktopScreenVision({
    api,
    authenticated,
    screenCaptureSnapshot: screenCapture.snapshot,
    getCapturePngBytes: screenCapture.getCapturePngBytes,
    assistanceSnapshot: assistance.snapshot,
    onVisionSuggestion: assistance.applyVisionSuggestion,
    getConversationSessionGeneration: () => conversationSessionGenerationRef.current,
  });
  const [activeView, setActiveView] = useState<'assistant' | 'settings' | 'profile'>('assistant');
  const productName = state.applicationInfo?.productName ?? 'Conversational Tool';
  const environmentLabel =
    state.applicationInfo?.environment === 'packaged' ? 'Packaged' : 'Development';
  const alwaysOnTop = state.windowState?.isAlwaysOnTop ?? false;
  const controlsDisabled =
    state.phase === 'INITIALIZING' || state.phase === 'WINDOW_OPERATION_PENDING';

  const handleSignOut = () => {
    void conversationSession.endSession();
    setActiveView('assistant');
    void signOut();
  };

  const handleClearScreenCapture = () => {
    void screenChange.stopMonitoring();
    screenCapture.clearCapture();
  };

  const handleNewSession = () => {
    void conversationSession.startNewSession();
  };

  return (
    <div className="assistant-shell flex h-screen flex-col overflow-hidden bg-background text-foreground">
      <AssistantHeader
        productName={productName}
        environmentLabel={environmentLabel}
        alwaysOnTop={alwaysOnTop}
        controlsDisabled={controlsDisabled}
        authenticatedUser={snapshot.user}
        activeView={activeView}
        signingOut={snapshot.phase === 'signing-out'}
        onOpenSettings={() => setActiveView('settings')}
        onOpenAssistant={() => setActiveView('assistant')}
        onOpenProfile={() => setActiveView('profile')}
        onSignOut={handleSignOut}
        onMinimize={() => {
          void minimize();
        }}
        onToggleAlwaysOnTop={() => {
          void toggleAlwaysOnTop();
        }}
        onClose={() => {
          void close();
        }}
      />
      <AssistantContent
        shellState={state}
        authSnapshot={snapshot}
        realtimeSnapshot={realtimeSnapshot}
        transcriptionSnapshot={transcription.snapshot}
        transcriptionStatusLabel={transcription.statusLabel}
        assistanceSnapshot={assistance.snapshot}
        assistanceStatusLabel={assistance.statusLabel}
        assistanceShowDisclosure={assistance.showDisclosure}
        conversationSessionSnapshot={conversationSession.snapshot}
        conversationSessionStatusLabel={conversationSession.statusLabel}
        audioSourceSnapshot={audioSource.snapshot}
        audioSourceLabel={audioSource.sourceLabel}
        screenCaptureSnapshot={screenCapture.snapshot}
        screenChangeSnapshot={screenChange.snapshot}
        screenChangeCanStart={screenChange.canStart}
        screenVisionSnapshot={screenVision.snapshot}
        screenVisionCanUnderstand={screenVision.canUnderstand}
        screenVisionCanScreenCode={screenVision.canScreenCode}
        screenVisionCanScreenDebug={screenVision.canScreenDebug}
        screenVisionShowDisclosure={screenVision.showDisclosure}
        screenVisionCodingInstruction={screenVision.codingInstruction}
        screenVisionDebuggingInstruction={screenVision.debuggingInstruction}
        activeView={activeView}
        profileDraft={professionalProfile.draft}
        profileDirty={professionalProfile.dirty}
        profileLoading={professionalProfile.loading}
        profileSaveState={professionalProfile.saveState}
        profileErrorMessage={professionalProfile.errorMessage}
        hasSavedProfile={Boolean(professionalProfile.profile)}
        personalizationEnabled={professionalProfile.personalizationEnabled}
        showPersonalizationDisclosure={professionalProfile.showPersonalizationDisclosure}
        onSignIn={signIn}
        onOpenExternal={openExternalPath}
        onRetryAuth={() => {
          void retryInitialization();
        }}
        onStartListening={() => {
          void transcription.startListening();
        }}
        onStopListening={() => {
          void transcription.stopListening();
        }}
        onClearTranscript={transcription.clearTranscript}
        onNewSession={handleNewSession}
        onRefreshAudioDevices={() => {
          void audioSource.refresh();
        }}
        onAudioSourceKindChange={audioSource.setKind}
        onMicrophoneDeviceChange={audioSource.setMicrophoneDeviceId}
        onApplicationSourceChange={audioSource.setApplicationSourceId}
        onToggleAutomatic={(enabled) => {
          if (enabled) {
            assistance.requestEnableAutomatic();
          } else {
            void assistance.disableAutomatic();
          }
        }}
        onAcknowledgeDisclosure={() => {
          void assistance.acknowledgeDisclosureAndEnable();
        }}
        onCancelDisclosure={assistance.cancelDisclosure}
        onTogglePersonalization={(enabled) => {
          if (enabled) {
            professionalProfile.requestEnablePersonalization();
          } else {
            void professionalProfile.disablePersonalization();
          }
        }}
        onAcknowledgePersonalizationDisclosure={
          professionalProfile.acknowledgePersonalizationDisclosure
        }
        onCancelPersonalizationDisclosure={professionalProfile.cancelPersonalizationDisclosure}
        onProfileDraftChange={professionalProfile.updateDraft}
        onProfileSave={() => {
          void professionalProfile.save();
        }}
        onProfileDiscard={professionalProfile.discard}
        onProfileDelete={() => {
          void professionalProfile.remove();
        }}
        onOpenAssistant={() => setActiveView('assistant')}
        onAssistanceModeChange={(mode) => {
          void assistance.setConversationMode(mode);
        }}
        onAssistanceStyleChange={(style) => {
          void assistance.setResponseStyle(style);
        }}
        onAssistanceLanguageChange={(language) => {
          void assistance.setOutputLanguage(language);
        }}
        onSuggestResponse={() => {
          void assistance.suggestResponse();
        }}
        onCopySuggestion={() => {
          void assistance.copySuggestion();
        }}
        onDismissSuggestion={assistance.dismissSuggestion}
        onOpenScreenCapture={() => {
          void screenCapture.openSourcePicker();
        }}
        onCancelScreenCapturePicker={screenCapture.cancelSourcePicker}
        onSelectScreenCaptureSource={screenCapture.selectSource}
        onCaptureScreen={() => {
          void screenCapture.captureSelected();
        }}
        onRecaptureScreen={() => {
          void screenCapture.recapture();
        }}
        onClearScreenCapture={handleClearScreenCapture}
        onStartScreenChangeMonitoring={() => {
          void screenChange.startMonitoring();
        }}
        onStopScreenChangeMonitoring={() => {
          void screenChange.stopMonitoring();
        }}
        onUnderstandScreen={() => {
          void screenVision.requestUnderstand();
        }}
        onScreenCoding={() => {
          void screenVision.requestScreenCoding();
        }}
        onScreenDebugging={() => {
          void screenVision.requestScreenDebugging();
        }}
        onScreenCodingInstructionChange={screenVision.setCodingInstruction}
        onScreenDebuggingInstructionChange={screenVision.setDebuggingInstruction}
        onAcknowledgeVisionDisclosure={() => {
          void screenVision.acknowledgeAndContinue();
        }}
        onCancelVisionDisclosure={screenVision.cancelDisclosure}
      />
    </div>
  );
}
