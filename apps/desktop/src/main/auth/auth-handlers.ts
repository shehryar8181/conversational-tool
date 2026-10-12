import type { BrowserWindow, IpcMainInvokeEvent } from 'electron';

import { DESKTOP_EVENT_AUTH_STATE_CHANGED } from '../../shared/types/desktop-events.js';
import type {
  DesktopAuthResult,
  DesktopAuthSnapshot,
  DesktopExternalAuthPath,
} from '../../shared/types/auth-types.js';
import {
  desktopExternalAuthPathSchema,
  desktopSignInRequestSchema,
} from '../../shared/validation/auth-schemas.js';
import type { DesktopConfig } from '../config/desktop-config.js';
import { IpcValidationError } from '../ipc/ipc-validation.js';
import { mainLogger } from '../lib/logger.js';
import { openApprovedExternalUrl } from '../security/external-links.js';
import type { SenderTrustContext } from '../security/sender-validation.js';
import { isTrustedIpcSender } from '../security/sender-validation.js';
import { registerDesktopDevice } from '../devices/device-registration.js';
import { resetProductAnalyticsConsentCache } from '../product-analytics/product-analytics-handlers.js';
import { startRealtimeIfAuthenticated, stopRealtime } from '../realtime/realtime-manager.js';
import { getAuthenticatedProfile, signInWithEmailPassword, signOut } from './auth-api-client.js';

export interface AuthHandlerContext {
  readonly getPrimaryWindow: () => BrowserWindow | null;
  readonly getSenderTrustContext: () => SenderTrustContext;
  readonly getConfig: () => DesktopConfig;
}

export function createAuthHandlers(context: AuthHandlerContext) {
  return {
    getSnapshot: async (event: IpcMainInvokeEvent): Promise<DesktopAuthResult> => {
      assertTrusted(event, context);
      return restoreSession(context);
    },
    signIn: async (event: IpcMainInvokeEvent, payload: unknown): Promise<DesktopAuthResult> => {
      assertTrusted(event, context);
      const parsed = desktopSignInRequestSchema.safeParse(payload);
      if (!parsed.success) {
        return {
          ok: false,
          errorCode: 'VALIDATION',
          snapshot: signedOutSnapshot(parsed.error.issues[0]?.message ?? 'Invalid sign-in input.'),
        };
      }

      const result = await signInWithEmailPassword(context.getConfig(), parsed.data);
      if (!result.ok) {
        const snapshot = signedOutSnapshot(result.message);
        emitAuthState(context, snapshot);
        return { ok: false, errorCode: result.errorCode, snapshot };
      }

      const snapshot: DesktopAuthSnapshot = {
        phase: 'authenticated',
        user: result.data,
        errorMessage: null,
      };
      startRealtimeIfAuthenticated(context.getConfig(), context.getPrimaryWindow);
      void registerDesktopDevice(context.getConfig());
      resetProductAnalyticsConsentCache();
      emitAuthState(context, snapshot);
      return { ok: true, snapshot };
    },
    signOut: async (event: IpcMainInvokeEvent): Promise<DesktopAuthResult> => {
      assertTrusted(event, context);
      stopRealtime('sign-out');
      resetProductAnalyticsConsentCache();
      const result = await signOut(context.getConfig());
      const snapshot = signedOutSnapshot(
        result.ok
          ? null
          : 'Signed out locally, but the server could not confirm session revocation.',
      );
      emitAuthState(context, snapshot);
      if (!result.ok) {
        return {
          ok: false,
          errorCode: result.errorCode,
          snapshot,
        };
      }
      return { ok: true, snapshot };
    },
    openExternalPath: async (
      event: IpcMainInvokeEvent,
      payload: unknown,
    ): Promise<{ ok: boolean; message?: string }> => {
      assertTrusted(event, context);
      const parsed = desktopExternalAuthPathSchema.safeParse(payload);
      if (!parsed.success) {
        throw new IpcValidationError('Invalid external auth path');
      }
      return openExternalAuthPath(context.getConfig(), parsed.data);
    },
  };
}

export async function restoreSession(context: AuthHandlerContext): Promise<DesktopAuthResult> {
  const result = await getAuthenticatedProfile(context.getConfig());
  if (!result.ok) {
    // Only a confirmed 401 (handled as ok + null user) means signed-out.
    // Network/server failures must not clear a potentially valid session.
    // Do not stop realtime on temporary outages.
    const snapshot: DesktopAuthSnapshot = {
      phase: 'error',
      user: null,
      errorMessage: result.message,
    };
    emitAuthState(context, snapshot);
    return { ok: false, errorCode: result.errorCode, snapshot };
  }

  if (!result.data) {
    stopRealtime('session-invalid');
    const snapshot = signedOutSnapshot(null);
    emitAuthState(context, snapshot);
    return { ok: true, snapshot };
  }

  const snapshot: DesktopAuthSnapshot = {
    phase: 'authenticated',
    user: result.data,
    errorMessage: null,
  };
  startRealtimeIfAuthenticated(context.getConfig(), context.getPrimaryWindow);
  void registerDesktopDevice(context.getConfig());
  resetProductAnalyticsConsentCache();
  emitAuthState(context, snapshot);
  return { ok: true, snapshot };
}

function openExternalAuthPath(
  config: DesktopConfig,
  path: DesktopExternalAuthPath,
): Promise<{ ok: boolean; message?: string }> {
  const suffix =
    path === 'register'
      ? '/register'
      : path === 'forgot-password'
        ? '/forgot-password'
        : '/verify-email';
  const target = `${config.webOrigin}${suffix}`;
  return openApprovedExternalUrl(target, {
    allowedOrigins: [config.webOrigin],
    allowHttpLocalhost: !config.isPackaged,
  }).then((opened) =>
    opened ? { ok: true } : { ok: false, message: 'Unable to open the customer web application.' },
  );
}

function signedOutSnapshot(errorMessage: string | null): DesktopAuthSnapshot {
  return {
    phase: 'signed-out',
    user: null,
    errorMessage,
  };
}

function assertTrusted(event: IpcMainInvokeEvent, context: AuthHandlerContext): void {
  if (!isTrustedIpcSender(event.sender, context.getSenderTrustContext())) {
    mainLogger.warn('Rejected auth IPC call from untrusted sender');
    throw new IpcValidationError('Untrusted IPC sender');
  }
}

function emitAuthState(context: AuthHandlerContext, snapshot: DesktopAuthSnapshot): void {
  const window = context.getPrimaryWindow();
  if (!window || window.isDestroyed()) {
    return;
  }
  window.webContents.send(DESKTOP_EVENT_AUTH_STATE_CHANGED, snapshot);
}
