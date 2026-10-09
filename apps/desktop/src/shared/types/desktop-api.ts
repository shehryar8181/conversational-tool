import type { WindowStateSnapshot } from './window-types.js';

export type DesktopRuntimeEnvironment = 'development' | 'packaged';

export interface ApplicationInfo {
  readonly productName: string;
  readonly version: string;
  readonly environment: DesktopRuntimeEnvironment;
}

export interface DesktopWindowControls {
  minimize(): Promise<void>;
  close(): Promise<void>;
  setAlwaysOnTop(enabled: boolean): Promise<WindowStateSnapshot>;
  getState(): Promise<WindowStateSnapshot>;
  onStateChanged(callback: (state: WindowStateSnapshot) => void): () => void;
}

export interface DesktopAPI {
  getApplicationInfo(): Promise<ApplicationInfo>;
  windowControls: DesktopWindowControls;
}

declare global {
  interface Window {
    desktopAPI: DesktopAPI;
  }
}

export {};
