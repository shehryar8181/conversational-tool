import { AssistantContent } from './assistant-content.js';
import { AssistantHeader } from './assistant-header.js';
import { useAssistantShell } from '../state/use-assistant-shell.js';

export function AssistantShell() {
  const { state, minimize, close, toggleAlwaysOnTop } = useAssistantShell();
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
      <AssistantContent state={state} />
    </div>
  );
}
