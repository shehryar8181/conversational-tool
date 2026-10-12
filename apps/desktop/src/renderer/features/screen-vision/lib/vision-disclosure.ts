const STORAGE_KEY = 'desktop.vision.disclosure.v1';

export function loadVisionDisclosureAcknowledged(): boolean {
  if (typeof localStorage === 'undefined') {
    return false;
  }
  try {
    return localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveVisionDisclosureAcknowledged(acknowledged: boolean): void {
  if (typeof localStorage === 'undefined') {
    return;
  }
  try {
    if (acknowledged) {
      localStorage.setItem(STORAGE_KEY, '1');
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // ignore quota / private mode
  }
}

export function clearVisionDisclosure(): void {
  saveVisionDisclosureAcknowledged(false);
}
