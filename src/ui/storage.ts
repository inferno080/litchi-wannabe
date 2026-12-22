const KEY = 'litchi.lastSheet';

/** The id of the sheet last opened on this device. */
export function lastSheet(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function rememberSheet(id: string) {
  try {
    localStorage.setItem(KEY, id);
  } catch {
    // Private browsing: the app just asks which month to open next time.
  }
}
