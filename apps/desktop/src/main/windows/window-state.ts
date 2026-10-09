import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { screen, type BrowserWindow, type Rectangle } from 'electron';

import type {
  PersistedWindowSettings,
  WindowBounds,
  WindowStateSnapshot,
} from '../../shared/types/window-types.js';
import { persistedWindowSettingsSchema } from '../../shared/validation/desktop-api-schemas.js';
import { mainLogger } from '../lib/logger.js';
import { WINDOW_DEFAULTS } from './window-config.js';

export function getDefaultPersistedSettings(): PersistedWindowSettings {
  return {
    alwaysOnTop: WINDOW_DEFAULTS.alwaysOnTop,
    bounds: null,
  };
}

export function loadPersistedWindowSettings(userDataPath: string): PersistedWindowSettings {
  const filePath = getSettingsPath(userDataPath);
  if (!existsSync(filePath)) {
    return getDefaultPersistedSettings();
  }

  try {
    const raw = JSON.parse(readFileSync(filePath, 'utf8')) as unknown;
    const parsed = persistedWindowSettingsSchema.safeParse(raw);
    if (!parsed.success) {
      mainLogger.warn('Ignoring invalid persisted window settings');
      return getDefaultPersistedSettings();
    }
    return parsed.data;
  } catch {
    mainLogger.warn('Failed to read persisted window settings; using defaults');
    return getDefaultPersistedSettings();
  }
}

export function savePersistedWindowSettings(
  userDataPath: string,
  settings: PersistedWindowSettings,
): void {
  const parsed = persistedWindowSettingsSchema.safeParse(settings);
  if (!parsed.success) {
    mainLogger.warn('Refusing to persist invalid window settings');
    return;
  }

  const directory = path.dirname(getSettingsPath(userDataPath));
  mkdirSync(directory, { recursive: true });
  writeFileSync(getSettingsPath(userDataPath), `${JSON.stringify(parsed.data, null, 2)}\n`, 'utf8');
}

export function resolveInitialBounds(persisted: WindowBounds | null): Rectangle {
  const display = screen.getPrimaryDisplay().workArea;
  const width = clamp(
    persisted?.width ?? WINDOW_DEFAULTS.width,
    WINDOW_DEFAULTS.minWidth,
    display.width,
  );
  const height = clamp(
    persisted?.height ?? WINDOW_DEFAULTS.height,
    WINDOW_DEFAULTS.minHeight,
    display.height,
  );

  const preferredX = persisted?.x ?? Math.round(display.x + display.width - width - 24);
  const preferredY = persisted?.y ?? Math.round(display.y + 24);

  return ensureBoundsOnDisplay({
    x: preferredX,
    y: preferredY,
    width,
    height,
  });
}

export function ensureBoundsOnDisplay(bounds: Rectangle): Rectangle {
  const displays = screen.getAllDisplays();
  const intersectsVisible = displays.some((display) =>
    rectanglesIntersect(bounds, display.workArea),
  );

  if (intersectsVisible) {
    return bounds;
  }

  const primary = screen.getPrimaryDisplay().workArea;
  return {
    width: clamp(bounds.width, WINDOW_DEFAULTS.minWidth, primary.width),
    height: clamp(bounds.height, WINDOW_DEFAULTS.minHeight, primary.height),
    x: Math.round(primary.x + primary.width - Math.min(bounds.width, primary.width) - 24),
    y: Math.round(primary.y + 24),
  };
}

export function captureWindowState(window: BrowserWindow): WindowStateSnapshot {
  const bounds = window.getBounds();
  return {
    isVisible: window.isVisible(),
    isMinimized: window.isMinimized(),
    isMaximized: window.isMaximized(),
    isAlwaysOnTop: window.isAlwaysOnTop(),
    width: bounds.width,
    height: bounds.height,
  };
}

export function capturePersistedSettings(window: BrowserWindow): PersistedWindowSettings {
  const bounds = window.getBounds();
  return {
    alwaysOnTop: window.isAlwaysOnTop(),
    bounds: {
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
    },
  };
}

function getSettingsPath(userDataPath: string): string {
  return path.join(userDataPath, 'window-settings.json');
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function rectanglesIntersect(a: Rectangle, b: Rectangle): boolean {
  return !(
    a.x + a.width < b.x ||
    b.x + b.width < a.x ||
    a.y + a.height < b.y ||
    b.y + b.height < a.y
  );
}
