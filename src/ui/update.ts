import { useEffect, useState } from 'react';

const TRIED = 'litchi.triedVersion';

/** Each build's script has its own file name, so the name identifies the version. */
export const versionOf = (page: Document) =>
  page.querySelector('script[type="module"][src]')?.getAttribute('src') ?? null;

/** Resolves to the live site's version when it differs from the one running. */
async function newerVersion(): Promise<string | null> {
  try {
    // "reload" skips the browser's saved copy and replaces it, so the next load is current too.
    const response = await fetch(location.href, { cache: 'reload' });
    if (!response.ok) return null;
    const live = versionOf(new DOMParser().parseFromString(await response.text(), 'text/html'));
    return live !== versionOf(document) ? live : null;
  } catch {
    // Offline: carry on with this version.
    return null;
  }
}

/** Remembers the attempt, so a page that keeps arriving stale can't reload forever. */
function firstTry(version: string): boolean {
  try {
    if (sessionStorage.getItem(TRIED) === version) return false;
    sessionStorage.setItem(TRIED, version);
    return true;
  } catch {
    return false;
  }
}

/**
 * Looks for a new version at launch and whenever the app comes back into view.
 * Loads it by itself while `idle`; otherwise returns true, so the app can offer it.
 */
export function useUpdate(idle: boolean): boolean {
  const [version, setVersion] = useState<string | null>(null);

  useEffect(() => {
    const check = () => {
      if (document.visibilityState === 'visible') newerVersion().then((found) => found && setVersion(found));
    };
    check();
    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
  }, []);

  useEffect(() => {
    if (version && idle && firstTry(version)) location.reload();
  }, [version, idle]);

  return version !== null;
}
