import { useEffect, useRef, useState } from 'react';

import { getDesktopApi } from '../../../hooks/use-desktop-api.js';
import { useDesktopAssistance } from '../../assistance/state/use-desktop-assistance.js';
import { useDesktopAuth } from '../../auth/state/use-desktop-auth.js';
import { useDesktopConversationHistory } from '../../conversation-history/state/use-desktop-conversation-history.js';
import { useDesktopConversationSession } from '../../conversation-session/state/use-desktop-conversation-session.js';
import { useDesktopProfessionalProfile } from '../../profile/state/use-desktop-professional-profile.js';
import { useDesktopRealtime } from '../../realtime/state/use-desktop-realtime.js';
import { useDesktopScreenCapture } from '../../screen-capture/state/use-desktop-screen-capture.js';
import { useDesktopScreenChange } from '../../screen-change/state/use-desktop-screen-change.js';
import { useDesktopLanguageBarrier } from '../../language-barrier/state/use-desktop-language-barrier.js';
import { useDesktopScreenVision } from '../../screen-vision/state/use-desktop-screen-vision.js';
import { useDesktopAudioSource } from '../../settings/state/use-desktop-audio-source.js';
import { useDesktopTranscription } from '../../transcription/state/use-desktop-transcription.js';
import { useDesktopUpdater } from '../../updater/state/use-desktop-updater.js';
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
  const updater = useDesktopUpdater(api);
  const authenticated =
    Boolean(api) && (snapshot.phase === 'authenticated' || snapshot.phase === 'signing-out');
  const audioSource = useDesktopAudioSource({ api, authenticated });
  const inputLanguagePreferenceRef = useRef('auto');
  const transcription = useDesktopTranscription({
    api,
    authenticated,
    realtimeSnapshot,
    audioSource: audioSource.snapshot,
    getInputLanguagePreference: () => inputLanguagePreferenceRef.current,
  });

  const conversationSessionGenerationRef = useRef(1);
  const conversationSessionIdRef = useRef('');
  const [activeView, setActiveView] = useState<
    'assistant' | 'history' | 'profile' | 'settings'
  >('assistant');
  const conversationHistory = useDesktopConversationHistory({
    api,
    authenticated,
    // Defer history list until the History tab is open (M53).
    listEnabled: authenticated && activeView === 'history',
  });
  const persistHistoryTurnRef = useRef(conversationHistory.persistTurn);
  persistHistoryTurnRef.current = conversationHistory.persistTurn;
  const ensureHistorySessionRef = useRef(conversationHistory.ensureSession);
  ensureHistorySessionRef.current = conversationHistory.ensureSession;

  const assistance = useDesktopAssistance({
    api,
    authenticated,
    realtimeSnapshot,
    transcriptionSnapshot: transcription.snapshot,
    getConversationSessionGeneration: () => conversationSessionGenerationRef.current,
    onPersistHistoryTurn: (input) => {
      const sessionId = conversationSessionIdRef.current;
      if (!sessionId) {
        return;
      }
      persistHistoryTurnRef.current({
        sessionId,
        requestId: input.requestId,
        turnId: input.turnId,
        questionText: input.questionText,
        answerText: input.answerText,
        conversationMode: input.conversationMode,
        requestKind: input.requestKind,
        triggerType: input.triggerType,
        automatic: input.automatic,
      });
    },
  });
  inputLanguagePreferenceRef.current = assistance.snapshot.inputLanguage;
  const professionalProfile = useDesktopProfessionalProfile({ api, authenticated });
  const screenCapture = useDesktopScreenCapture({ api, authenticated });
  const screenChange = useDesktopScreenChange({
    api,
    authenticated,
    selectedSourceId: resolveMonitorSourceId(screenCapture.snapshot),
  });

  const languageBarrierClearRef = useRef<() => void>(() => undefined);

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
    clearLanguageBarrier: () => {
      languageBarrierClearRef.current();
    },
  };

  const conversationSession = useDesktopConversationSession({
    authenticated,
    cleanup: conversationCleanup,
  });
  conversationSessionGenerationRef.current = conversationSession.snapshot.sessionGeneration;
  conversationSessionIdRef.current = conversationSession.snapshot.conversationSessionId;

  const languageBarrier = useDesktopLanguageBarrier({
    api,
    authenticated,
    transcriptionSnapshot: transcription.snapshot,
    conversationSessionId: conversationSession.snapshot.conversationSessionId,
    conversationSessionGeneration: conversationSession.snapshot.sessionGeneration,
    inputLanguagePreference: assistance.snapshot.inputLanguage,
  });
  languageBarrierClearRef.current = languageBarrier.clearTranslations;

  useEffect(() => {
    if (!authenticated) {
      return;
    }
    const sessionId = conversationSession.snapshot.conversationSessionId;
    if (!sessionId || conversationSession.snapshot.phase === 'ended') {
      return;
    }
    ensureHistorySessionRef.current(
      sessionId,
      assistance.snapshot.conversationMode,
      conversationSession.snapshot.startedAtMs
        ? new Date(conversationSession.snapshot.startedAtMs).toISOString()
        : undefined,
    );
  }, [
    authenticated,
    conversationSession.snapshot.conversationSessionId,
    conversationSession.snapshot.phase,
    conversationSession.snapshot.startedAtMs,
    assistance.snapshot.conversationMode,
  ]);

  const screenVision = useDesktopScreenVision({
    api,
    authenticated,
    screenCaptureSnapshot: screenCapture.snapshot,
    getCapturePngBytes: screenCapture.getCapturePngBytes,
    assistanceSnapshot: assistance.snapshot,
    onVisionSuggestion: assistance.applyVisionSuggestion,
    getConversationSessionGeneration: () => conversationSessionGenerationRef.current,
  });
  const productName = state.applicationInfo?.productName ?? 'Conversational Tool';
  const environmentLabel =
    state.applicationInfo?.environment === 'packaged' ? 'Packaged' : 'Development';
  const alwaysOnTop = state.windowState?.isAlwaysOnTop ?? false;
  const controlsDisabled =
    state.phase === 'INITIALIZING' || state.phase === 'WINDOW_OPERATION_PENDING';

  const handleSignOut = () => {
    const endingId = conversationSessionIdRef.current;
    if (endingId) {
      conversationHistory.endHistorySession(endingId);
    }
    void conversationSession.endSession();
    setActiveView('assistant');
    void signOut();
  };

  const handleClearScreenCapture = () => {
    void screenChange.stopMonitoring();
    screenCapture.clearCapture();
  };

  const handleNewSession = () => {
    const previousId = conversationSessionIdRef.current;
    if (previousId) {
      conversationHistory.endHistorySession(previousId);
    }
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
        onOpenHistory={() => setActiveView('history')}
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
        api={api}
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
        conversationHistory={conversationHistory}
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
        updaterSnapshot={updater.snapshot}
        updaterBusy={updater.busy}
        updaterActionMessage={updater.actionMessage}
        onUpdaterCheck={() => {
          void updater.check();
        }}
        onUpdaterDownload={() => {
          void updater.download();
        }}
        onUpdaterInstall={() => {
          void updater.install();
        }}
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
        onProfileReload={() => {
          void professionalProfile.refresh();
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
        onAssistanceInputLanguageChange={(language) => {
          assistance.setInputLanguage(language);
        }}
        onSuggestResponse={() => {
          void assistance.suggestResponse();
        }}
        onMeetingSummary={() => {
          void assistance.requestMeetingSummary();
        }}
        onMeetingActionItems={() => {
          void assistance.requestMeetingActionItems();
        }}
        onClientClarifyRequirements={() => {
          void assistance.requestClientClarifyRequirements();
        }}
        onClientFollowUpDraft={() => {
          void assistance.requestClientFollowUpDraft();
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
        languageBarrierSnapshot={languageBarrier.snapshot}
        onToggleLanguageBarrier={languageBarrier.setEnabled}
        onLanguageBarrierSourceChange={languageBarrier.setSourceLanguage}
        onLanguageBarrierComprehensionChange={languageBarrier.setComprehensionLanguage}
        onLanguageBarrierReplyChange={languageBarrier.setReplyLanguage}
        onLanguageBarrierPause={() => languageBarrier.setPaused(true)}
        onLanguageBarrierResume={() => languageBarrier.setPaused(false)}
        onLanguageBarrierStop={() => languageBarrier.setEnabled(false)}
        onLanguageBarrierTranslateLatest={languageBarrier.translateLatestManual}
        onLanguageBarrierRetry={languageBarrier.retryTranslation}
        onLanguageBarrierSuggestReply={(instruction, segmentId) => {
          void languageBarrier.suggestReply(instruction, segmentId);
        }}
        onLanguageBarrierClearSuggestedReply={languageBarrier.clearSuggestedReply}
        onLanguageBarrierCopyText={(text) => {
          void api?.assistance.copyText(text);
        }}
      />
    </div>
  );
}
