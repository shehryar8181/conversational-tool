import type { DesktopAPI } from '../../shared/types/desktop-api.js';

export function getDesktopApi(): DesktopAPI | null {
  if (typeof window === 'undefined') {
    return null;
  }
  return window.desktopAPI ?? null;
}
