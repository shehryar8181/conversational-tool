import { randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import path from 'node:path';

import { app } from 'electron';

import type { DesktopConfig } from '../config/desktop-config.js';
import { getDesktopAuthSession } from '../auth/auth-session.js';
import { mainLogger } from '../lib/logger.js';
import { getApplicationInfo } from '../services/application-info-service.js';

const REQUEST_TIMEOUT_MS = 15_000;
const INSTANCE_FILE = 'client-instance-id.txt';

function instanceFilePath(): string {
  return path.join(app.getPath('userData'), INSTANCE_FILE);
}

/** Stable installation UUID used for device registry (not a hardware fingerprint). */
export function getOrCreateClientInstanceId(): string {
  const filePath = instanceFilePath();
  try {
    if (existsSync(filePath)) {
      const existing = readFileSync(filePath, 'utf8').trim();
      if (/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(existing)) {
        return existing;
      }
    }
  } catch {
    // Fall through to create.
  }
  const next = randomUUID();
  try {
    mkdirSync(path.dirname(filePath), { recursive: true });
    writeFileSync(filePath, next, 'utf8');
  } catch (error) {
    mainLogger.warn('Unable to persist desktop client instance id', {
      reason: error instanceof Error ? error.name : 'unknown',
    });
  }
  return next;
}

/** In-flight dedupe so StrictMode / restoreSession retries share one POST (M53). */
let inFlightRegistration: Promise<void> | null = null;

/**
 * Register or refresh this installation with the account device registry.
 * Server may emit desktop_app_connected (consent-gated) on first create.
 * Never throws into auth flows.
 */
export async function registerDesktopDevice(config: DesktopConfig): Promise<void> {
  if (inFlightRegistration) {
    return inFlightRegistration;
  }
  inFlightRegistration = (async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const info = getApplicationInfo();
      const platform =
        process.platform === 'win32' ? 'WINDOWS' : process.platform === 'darwin' ? 'MACOS' : 'LINUX';
      const response = await getDesktopAuthSession().fetch(
        `${config.apiOrigin}${config.apiV1Prefix}/devices`,
        {
          method: 'POST',
          headers: {
            accept: 'application/json',
            'content-type': 'application/json',
            origin: config.authRequestOrigin,
          },
          body: JSON.stringify({
            clientInstanceId: getOrCreateClientInstanceId(),
            name: `${info.productName} Desktop`,
            platform,
            appVersion: info.version,
          }),
          signal: controller.signal,
          credentials: 'include',
        },
      );
      if (!response.ok) {
        mainLogger.warn('Desktop device registration failed', { status: response.status });
      }
    } catch (error) {
      mainLogger.warn('Desktop device registration failed', {
        reason: error instanceof Error ? error.name : 'unknown',
      });
    } finally {
      clearTimeout(timeout);
    }
  })().finally(() => {
    inFlightRegistration = null;
  });
  return inFlightRegistration;
}
