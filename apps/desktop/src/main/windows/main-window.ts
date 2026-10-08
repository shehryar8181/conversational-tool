import { BrowserWindow } from 'electron';

export interface MainWindowOptions {
  preloadPath: string;
  rendererDevUrl?: string;
  rendererFilePath: string;
}

export function createMainWindow(options: MainWindowOptions): BrowserWindow {
  const window = new BrowserWindow({
    width: 960,
    height: 640,
    show: true,
    webPreferences: {
      preload: options.preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  if (options.rendererDevUrl) {
    void window.loadURL(options.rendererDevUrl);
  } else {
    void window.loadFile(options.rendererFilePath);
  }

  return window;
}
