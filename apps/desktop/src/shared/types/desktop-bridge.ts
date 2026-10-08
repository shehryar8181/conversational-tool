export interface DesktopBridge {
  getAppName: () => string;
  getFoundationStatus: () => 'ready';
}

declare global {
  interface Window {
    desktopBridge: DesktopBridge;
  }
}

export {};
