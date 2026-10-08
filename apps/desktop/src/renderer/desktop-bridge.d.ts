interface DesktopBridge {
  getAppName: () => string;
  getFoundationStatus: () => 'ready';
}

interface Window {
  desktopBridge: DesktopBridge;
}
