import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { app, BrowserWindow } from 'electron';

import { createMainWindow } from './windows/main-window.js';

const currentDir = path.dirname(fileURLToPath(import.meta.url));

async function bootstrap(): Promise<void> {
  await app.whenReady();

  createMainWindow({
    preloadPath: path.join(currentDir, '../preload/index.js'),
    rendererDevUrl: process.env.VITE_DEV_SERVER_URL,
    rendererFilePath: path.join(currentDir, '../renderer/index.html'),
  });

  console.log('[desktop] main process ready');

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow({
        preloadPath: path.join(currentDir, '../preload/index.js'),
        rendererDevUrl: process.env.VITE_DEV_SERVER_URL,
        rendererFilePath: path.join(currentDir, '../renderer/index.html'),
      });
    }
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

bootstrap().catch((error: unknown) => {
  console.error('[desktop] failed to start', error);
  app.quit();
});
