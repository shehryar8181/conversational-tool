import { getDesktopApi } from '../../../hooks/use-desktop-api.js';
import { useDesktopAuth } from '../../auth/state/use-desktop-auth.js';
import { useDesktopRealtime } from '../../realtime/state/use-desktop-realtime.js';
import { useDesktopTranscription } from '../../transcription/state/use-desktop-transcription.js';
import { useAssistantShell } from '../state/use-assistant-shell.js';
import { AssistantContent } from './assistant-content.js';
import { AssistantHeader } from './assistant-header.js';

export function AssistantShell() {
  const api = getDesktopApi();
  const { state, minimize, close, toggleAlwaysOnTop } = useAssistantShell();
  const { snapshot, signIn, signOut, openExternalPath, retryInitialization } = useDesktopAuth();
  const { snapshot: realtimeSnapshot } = useDesktopRealtime();
  const transcription = useDesktopTranscription({
    api,
    authenticated:
      Boolean(api) && (snapshot.phase === 'authenticated' || snapshot.phase === 'signing-out'),
    realtimeSnapshot,
  });
  const productName = state.applicationInfo?.productName ?? 'Conversational Tool';
  const environmentLabel =
    state.applicationInfo?.environment === 'packaged' ? 'Packaged' : 'Development';
  const alwaysOnTop = state.windowState?.isAlwaysOnTop ?? false;
  const controlsDisabled =
    state.phase === 'INITIALIZING' || state.phase === 'WINDOW_OPERATION_PENDING';

  return (
    <div className="assistant-shell flex h-screen flex-col overflow-hidden bg-background text-foreground">
      <AssistantHeader
        productName={productName}
        environmentLabel={environmentLabel}
        alwaysOnTop={alwaysOnTop}
        controlsDisabled={controlsDisabled}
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
        onSignIn={signIn}
        onSignOut={() => {
          void transcription.stopListening();
          void signOut();
        }}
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
      />
    </div>
  );
}
