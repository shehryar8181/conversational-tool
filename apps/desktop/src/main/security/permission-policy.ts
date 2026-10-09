import { session } from 'electron';

import { mainLogger } from '../lib/logger.js';

/**
 * Default-deny Electron permission policy for M11.
 * Microphone, camera, and screen capture arrive in later milestones with
 * explicit consent UX — they must not be requested or granted here.
 */
export function applyDefaultDenyPermissionPolicy(): void {
  const defaultSession = session.defaultSession;

  defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    mainLogger.info('Denied Electron permission request', { permission });
    callback(false);
  });

  defaultSession.setPermissionCheckHandler((_webContents, permission) => {
    mainLogger.debug('Permission check denied', { permission });
    return false;
  });
}
