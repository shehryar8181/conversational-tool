import type { DesktopAPI } from '../shared/types/desktop-api.js';

declare global {
  interface Window {
    desktopAPI: DesktopAPI;
  }
}

export {};
