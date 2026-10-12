/**
 * Clear account-scoped desktop preferences when the user signs out or the
 * account is observed as deleted (M50). Does not uninstall the application.
 * Server cannot reach offline devices — this runs locally when the app observes
 * a sign-out / deleted session.
 */
const ACCOUNT_SCOPED_KEYS = [
  'desktop.assistance.preferences.v1',
  'desktop.language-barrier.preferences.v1',
  'desktop.vision.disclosure.v1',
  'desktop.profile.personalization-disclosure.v1',
] as const;

export function clearAccountScopedLocalData(): void {
  if (typeof localStorage === 'undefined') {
    return;
  }
  for (const key of ACCOUNT_SCOPED_KEYS) {
    try {
      localStorage.removeItem(key);
    } catch {
      // Ignore quota / access errors — best-effort local cleanup.
    }
  }
}
