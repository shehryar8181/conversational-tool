import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

describe('preload surface', () => {
  it('exposes only desktopAPI through contextBridge', () => {
    const preloadDir = path.dirname(fileURLToPath(import.meta.url));
    const indexSource = readFileSync(path.join(preloadDir, 'index.ts'), 'utf8');
    const apiSource = readFileSync(path.join(preloadDir, 'desktop-api.ts'), 'utf8');
    const eventsSource = readFileSync(path.join(preloadDir, 'event-subscriptions.ts'), 'utf8');

    expect(indexSource).toContain("exposeInMainWorld('desktopAPI'");
    expect(indexSource).not.toContain("exposeInMainWorld('electron'");
    expect(apiSource).not.toContain('ipcRenderer.send');
    expect(apiSource).not.toContain('exposeInMainWorld');
    expect(eventsSource).toContain('ALLOWED_EVENTS');
    expect(eventsSource).toContain('DESKTOP_EVENT_AUTH_STATE_CHANGED');
    expect(eventsSource).toContain('removeListener');
    expect(apiSource).toContain('authGetSnapshot');
    expect(apiSource).toContain('authSignIn');
    expect(apiSource).toContain('authSignOut');
    expect(apiSource).toContain('realtimeGetSnapshot');
    expect(apiSource).toContain('realtimeStart');
    expect(apiSource).toContain('transcriptionStart');
    expect(eventsSource).toContain('DESKTOP_EVENT_TRANSCRIPTION_MESSAGE');
    expect(apiSource).toContain('screenCaptureListSources');
    expect(apiSource).toContain('screenCaptureCapture');
    expect(apiSource).toContain('screenChangeStart');
    expect(apiSource).toContain('screenChangeStop');
    expect(apiSource).toContain('screenVisionUnderstand');
    expect(apiSource).toContain('languageBarrierTranslate');
    expect(apiSource).toContain('languageBarrierSuggestReply');
    expect(apiSource).toContain('updaterGetSnapshot');
    expect(apiSource).toContain('updaterCheck');
    expect(apiSource).toContain('updaterDownload');
    expect(apiSource).toContain('updaterInstall');
    expect(apiSource).toContain('productAnalyticsGetConsent');
    expect(apiSource).toContain('productAnalyticsSetConsent');
    expect(apiSource).toContain('productAnalyticsTrack');
    expect(eventsSource).toContain('DESKTOP_EVENT_SCREEN_CHANGE_STATE');
    expect(eventsSource).toContain('DESKTOP_EVENT_UPDATER_STATE_CHANGED');
    expect(apiSource).not.toContain('ipcRenderer.invoke(channel');
  });
});
