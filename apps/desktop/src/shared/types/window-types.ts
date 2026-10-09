export interface WindowBounds {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface WindowStateSnapshot {
  readonly isVisible: boolean;
  readonly isMinimized: boolean;
  readonly isMaximized: boolean;
  readonly isAlwaysOnTop: boolean;
  readonly width: number;
  readonly height: number;
}

export interface PersistedWindowSettings {
  readonly alwaysOnTop: boolean;
  readonly bounds: WindowBounds | null;
}
