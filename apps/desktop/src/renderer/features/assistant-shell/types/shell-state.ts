import type { ApplicationInfo } from '../../../../shared/types/desktop-api.js';
import type { WindowStateSnapshot } from '../../../../shared/types/window-types.js';

export type AssistantShellPhase = 'INITIALIZING' | 'READY' | 'WINDOW_OPERATION_PENDING' | 'ERROR';

export interface AssistantShellState {
  readonly phase: AssistantShellPhase;
  readonly applicationInfo: ApplicationInfo | null;
  readonly windowState: WindowStateSnapshot | null;
  readonly errorMessage: string | null;
}
