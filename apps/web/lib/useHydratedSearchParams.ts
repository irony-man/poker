'use client';

import { useMemo, useSyncExternalStore } from 'react';

const listeners = new Set<() => void>();
let patched = false;

function emit() {
  for (const listener of listeners) listener();
}

/** Next client navigations update the URL through history, not always popstate. */
function ensureHistoryPatched() {
  if (patched || typeof window === 'undefined') return;
  patched = true;
  window.addEventListener('popstate', emit);
  for (const method of ['pushState', 'replaceState'] as const) {
    const original = history[method].bind(history);
    history[method] = function patchedHistory(
      this: History,
      ...args: Parameters<History['pushState']>
    ) {
      const result = original(...args);
      // Next updates history inside an insertion effect, where React forbids sync updates.
      queueMicrotask(emit);
      return result;
    };
  }
}

function subscribe(listener: () => void) {
  ensureHistoryPatched();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function clientSearch() {
  return window.location.search;
}

function serverSearch() {
  return '';
}

/**
 * Query string after hydration. Empty on the server and during the first client
 * paint so public pages can SSR real HTML without a `useSearchParams` Suspense hole.
 */
export function useHydratedSearchParams(): URLSearchParams {
  const search = useSyncExternalStore(subscribe, clientSearch, serverSearch);
  return useMemo(() => new URLSearchParams(search.startsWith('?') ? search.slice(1) : search), [search]);
}
