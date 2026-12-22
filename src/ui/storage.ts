import type { PickedFile } from '../backend/google';

const KEY = 'litchi.sheets';

/** The sheets picked on this device, most recently opened first. Names and ids only. */
export function savedSheets(): PickedFile[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(value) ? value.filter((f) => typeof f?.id === 'string' && typeof f?.name === 'string') : [];
  } catch {
    return [];
  }
}

export function rememberSheets(files: PickedFile[]): PickedFile[] {
  const ids = new Set(files.map((f) => f.id));
  const next = [...files, ...savedSheets().filter((f) => !ids.has(f.id))].slice(0, 24);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Private browsing: the list just lasts for this visit.
  }
  return next;
}
