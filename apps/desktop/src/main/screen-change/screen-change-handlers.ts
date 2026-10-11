import type { IpcMainInvokeEvent } from 'electron';

import type {
  ScreenChangeGetSnapshotResult,
  ScreenChangeStartResult,
  ScreenChangeStopResult,
} from '../../shared/types/screen-change-types.js';
import { INITIAL_SCREEN_CHANGE_SNAPSHOT } from '../../shared/types/screen-change-types.js';
import { screenChangeStartRequestSchema } from '../../shared/validation/screen-change-schemas.js';
import type { DesktopIpcContext } from '../ipc/register-ipc-handlers.js';
import { IpcValidationError } from '../ipc/ipc-validation.js';
import { mainLogger } from '../lib/logger.js';
import { isTrustedIpcSender } from '../security/sender-validation.js';
import { createScreenChangeMonitor, type ScreenChangeMonitor } from './screen-change-monitor.js';
import type { DesktopCapturerGetSources } from './screen-change-sample.js';

export interface ScreenChangeHandlerDeps {
  readonly getSources?: DesktopCapturerGetSources;
  readonly monitor?: ScreenChangeMonitor;
}

function assertTrusted(event: IpcMainInvokeEvent, context: DesktopIpcContext): void {
  if (!isTrustedIpcSender(event.sender, context.getSenderTrustContext())) {
    mainLogger.warn('Rejected screen-change IPC call from untrusted sender');
    throw new IpcValidationError('Untrusted IPC sender');
  }
}

function untrustedStartResult(): ScreenChangeStartResult {
  return {
    ok: false,
    snapshot: { ...INITIAL_SCREEN_CHANGE_SNAPSHOT },
    code: 'capture_failed',
    message: 'Unable to start monitoring from this window. Restart the desktop app and try again.',
  };
}

export function createScreenChangeHandlers(
  context: DesktopIpcContext,
  deps: ScreenChangeHandlerDeps = {},
) {
  const monitor =
    deps.monitor ??
    createScreenChangeMonitor({
      getPrimaryWindow: context.getPrimaryWindow,
      getSources: deps.getSources,
    });

  return {
    getMonitor(): ScreenChangeMonitor {
      return monitor;
    },

    async start(event: IpcMainInvokeEvent, raw: unknown): Promise<ScreenChangeStartResult> {
      try {
        assertTrusted(event, context);
      } catch (error) {
        if (error instanceof IpcValidationError) {
          return untrustedStartResult();
        }
        throw error;
      }

      const parsed = screenChangeStartRequestSchema.safeParse(raw);
      if (!parsed.success) {
        return {
          ok: false,
          snapshot: monitor.getSnapshot(),
          code: 'invalid_selection',
          message: 'Select a valid screen or window before monitoring.',
        };
      }

      return monitor.start(parsed.data.sourceId);
    },

    async stop(event: IpcMainInvokeEvent): Promise<ScreenChangeStopResult> {
      try {
        assertTrusted(event, context);
      } catch (error) {
        if (error instanceof IpcValidationError) {
          return { ok: true, snapshot: { ...INITIAL_SCREEN_CHANGE_SNAPSHOT } };
        }
        throw error;
      }
      return monitor.stop();
    },

    async getSnapshot(event: IpcMainInvokeEvent): Promise<ScreenChangeGetSnapshotResult> {
      try {
        assertTrusted(event, context);
      } catch (error) {
        if (error instanceof IpcValidationError) {
          return { ok: true, snapshot: { ...INITIAL_SCREEN_CHANGE_SNAPSHOT } };
        }
        throw error;
      }
      return { ok: true, snapshot: monitor.getSnapshot() };
    },

    dispose(): void {
      monitor.dispose();
    },
  };
}

export type ScreenChangeHandlers = ReturnType<typeof createScreenChangeHandlers>;
