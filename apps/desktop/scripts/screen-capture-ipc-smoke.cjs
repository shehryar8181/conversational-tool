/**
 * Boots Electron with the built preload + IPC handlers and invokes
 * screen-capture list + capture from the renderer main world.
 *
 * SCREEN_CAPTURE_SMOKE_MODE=packaged|unpackaged-file
 */
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { app, BrowserWindow } = require('electron');

const root = path.resolve(__dirname, '..');
const preloadPath = path.join(root, 'dist', 'preload', 'index.js');
const mode = process.env.SCREEN_CAPTURE_SMOKE_MODE || 'packaged';
const outFile = path.join(root, 'scripts', `screen-capture-ipc-smoke-${mode}.json`);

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
        allowFileRenderer: !isPackaged,
      }),
      userDataPath: app.getPath('userData'),
    });

    const tmpHtml = path.join(app.getPath('temp'), `screen-capture-smoke-${mode}.html`);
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
         (r) => ({ settled: 'fulfilled', ok: r.ok, code: r.code || null, count: (r.sources||[]).length, firstId: (r.sources&&r.sources[0]&&r.sources[0].id) || null, message: r.message || null }),
         (e) => ({ settled: 'rejected', message: String(e && e.message || e) })
       )`,
    );

    if (!listed || listed.settled !== 'fulfilled' || !listed.ok || !listed.firstId) {
      primaryWindow.destroy();
      finish({ mode, url, listed, ok: false }, 2);
      return;
    }

    const captured = await primaryWindow.webContents.executeJavaScript(
      `window.desktopAPI.screenCapture.capture({ sourceId: ${JSON.stringify(listed.firstId)} }).then(
         (r) => ({
           settled: 'fulfilled',
           ok: r.ok,
           code: r.code || null,
           message: r.message || null,
           width: r.image && r.image.width,
           height: r.image && r.image.height,
           byteLength: r.image && r.image.byteLength,
           sourceId: r.image && r.image.sourceId,
         }),
         (e) => ({ settled: 'rejected', message: String(e && e.message || e) })
       )`,
    );

    const ok =
      captured &&
      captured.settled === 'fulfilled' &&
      captured.ok === true &&
      captured.width > 0 &&
      captured.height > 0 &&
      captured.byteLength > 0 &&
      captured.sourceId === listed.firstId;

    primaryWindow.destroy();
    finish({ mode, url, listed, captured, ok }, ok ? 0 : 2);
  } catch (error) {
    finish({ mode, fatal: String(error && error.stack ? error.stack : error), ok: false }, 1);
  }
});
