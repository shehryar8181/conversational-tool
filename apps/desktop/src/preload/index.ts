import { contextBridge } from 'electron';

/**
 * Minimal typed preload bridge.
 * Do not expose arbitrary IPC send/invoke channels.
 */
export interface DesktopBridge {
  getAppName: () => string;
  getFoundationStatus: () => 'ready';
}

const bridge: DesktopBridge = {
  getAppName: () => 'Conversational Tool Desktop',
  getFoundationStatus: () => 'ready',
};

contextBridge.exposeInMainWorld('desktopBridge', bridge);
