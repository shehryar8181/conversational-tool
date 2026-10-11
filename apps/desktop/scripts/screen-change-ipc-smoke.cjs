/**
 * Boots Electron with the built preload + IPC handlers and invokes
 * screen-change start/stop for a listed source (real desktopCapturer samples).
 * Does not prove UI change detection against live screen content transitions.
 *
 * SCREEN_CHANGE_SMOKE_MODE=packaged|unpackaged-file
 */
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { app, BrowserWindow } = require('electron');

const root = path.resolve(__dirname, '..');
const preloadPath = path.join(root, 'dist', 'preload', 'index.js');
const mode = process.env.SCREEN_CHANGE_SMOKE_MODE || 'packaged';
const outFile = path.join(root, 'scripts', `screen-change-ipc-smoke-${mode}.json`);

let primaryWindow = null;

function finish(payload, code) {
  fs.writeFileSync(outFile, JSON.stringify(payload, null, 2), 'utf8');
  process.stdout.write(`${JSON.stringify(payload)}\n`);
  app.exit(code);
}

app.whenReady().then(async () => {
  try {
    const registerUrl = pathToFileURL(
      path.join(root, 'dist', 'main', 'ipc', 'register-ipc-handlers.js'),
    ).href;
    const { registerIpcHandlers } = await import(registerUrl);

    const isPackaged = mode === 'packaged';
    registerIpcHandlers({
      getPrimaryWindow: () => primaryWindow,
      getConfig: () => ({
        apiOrigin: 'http://127.0.0.1:9',
        webOrigin: 'http://127.0.0.1:9',
        authOrigin: 'http://127.0.0.1:9',
        apiBaseUrl: 'http://127.0.0.1:9',
        webBaseUrl: 'http://127.0.0.1:9',
      }),
      getSenderTrustContext: () => ({
        isPackaged,
        primaryWebContentsId: primaryWindow?.webContents.id ?? null,
        devServerOrigin: 'http://localhost:5173',
      }),
      userDataPath: app.getPath('userData'),
    });

    const tmpHtml = path.join(app.getPath('temp'), `screen-change-smoke-${mode}.html`);
    fs.writeFileSync(tmpHtml, '<!doctype html><title>smoke</title><body>ok</body>', 'utf8');

    primaryWindow = new BrowserWindow({
      show: false,
      width: 400,
      height: 400,
      webPreferences: {
        preload: preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });

    await primaryWindow.loadFile(tmpHtml);
    const url = primaryWindow.webContents.getURL();

    const listed = await primaryWindow.webContents.executeJavaScript(
      `window.desktopAPI.screenCapture.listSources().then(
         (r) => ({ settled: 'fulfilled', ok: r.ok, count: (r.sources||[]).length, firstId: (r.sources&&r.sources[0]&&r.sources[0].id) || null, message: r.message || null }),
         (e) => ({ settled: 'rejected', message: String(e && e.message || e) })
       )`,
    );

    if (!listed || listed.settled !== 'fulfilled' || !listed.ok || !listed.firstId) {
      primaryWindow.destroy();
      finish({ mode, url, listed, ok: false, stage: 'list' }, 2);
      return;
    }

    const started = await primaryWindow.webContents.executeJavaScript(
      `window.desktopAPI.screenChange.start({ sourceId: ${JSON.stringify(listed.firstId)} }).then(
         (r) => ({
           settled: 'fulfilled',
           ok: r.ok,
           phase: r.snapshot && r.snapshot.phase,
           monitoring: r.snapshot && r.snapshot.monitoring,
           lastChange: r.snapshot && r.snapshot.lastChange,
           code: r.code || null,
           message: r.message || null,
           keys: r.snapshot ? Object.keys(r.snapshot) : [],
           serialized: JSON.stringify(r)
         }),
         (e) => ({ settled: 'rejected', message: String(e && e.message || e) })
       )`,
    );

    if (
      !started ||
      started.settled !== 'fulfilled' ||
      !started.ok ||
      started.phase !== 'monitoring' ||
      started.lastChange !== null ||
      /pngBytes|base64|pixels|bitmap/i.test(started.serialized || '')
    ) {
      primaryWindow.destroy();
      finish({ mode, url, listed, started, ok: false, stage: 'start' }, 3);
      return;
    }

    const stopped = await primaryWindow.webContents.executeJavaScript(
      `window.desktopAPI.screenChange.stop().then(
         (r) => ({
           settled: 'fulfilled',
           ok: r.ok,
           phase: r.snapshot && r.snapshot.phase,
           monitoring: r.snapshot && r.snapshot.monitoring
         }),
         (e) => ({ settled: 'rejected', message: String(e && e.message || e) })
       )`,
    );

    primaryWindow.destroy();

    const ok =
      stopped &&
      stopped.settled === 'fulfilled' &&
      stopped.ok &&
      stopped.monitoring === false &&
      stopped.phase === 'stopped';

    finish({ mode, url, listed, started, stopped, ok }, ok ? 0 : 4);
  } catch (error) {
    finish(
      {
        mode,
        ok: false,
        stage: 'exception',
        message: error instanceof Error ? error.message : String(error),
      },
      1,
    );
  }
});
