/**
 * Best-effort signal that the user has active capture/work that should not be
 * interrupted by quitAndInstall. Explicit confirmation remains required.
 */
let criticalWorkActive = false;

export function setCriticalDesktopWorkActive(active: boolean): void {
  criticalWorkActive = active;
}

export function isCriticalDesktopWorkActive(): boolean {
  return criticalWorkActive;
}
