'use client';

import { useEffect, useState } from 'react';

/** Whether the hand-result modal opens after each poker hand. */

export const DEFAULT_SHOW_WIN_MODAL = true;
export const WIN_MODAL_STORAGE_KEY = 'pokr-show-win-modal';
export const WIN_MODAL_EVENT = 'pokr-show-win-modal';

export function loadSavedShowWinModal(): boolean {
  if (typeof window === 'undefined') return DEFAULT_SHOW_WIN_MODAL;
  try {
    const raw = window.localStorage.getItem(WIN_MODAL_STORAGE_KEY);
    return raw == null ? DEFAULT_SHOW_WIN_MODAL : raw !== 'false';
  } catch {
    return DEFAULT_SHOW_WIN_MODAL;
  }
}

export function saveShowWinModal(show: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(WIN_MODAL_STORAGE_KEY, String(show));
  } catch {
    /* quota / private mode */
  }
  window.dispatchEvent(new CustomEvent(WIN_MODAL_EVENT, { detail: show }));
}

export function subscribeShowWinModal(listener: (show: boolean) => void): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const onCustom = (event: Event) => {
    listener((event as CustomEvent).detail !== false);
  };
  const onStorage = (event: StorageEvent) => {
    if (event.key !== WIN_MODAL_STORAGE_KEY) return;
    listener(loadSavedShowWinModal());
  };
  window.addEventListener(WIN_MODAL_EVENT, onCustom);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(WIN_MODAL_EVENT, onCustom);
    window.removeEventListener('storage', onStorage);
  };
}

/** Live hand-result modal preference. Updates when Profile saves. */
export function useShowWinModal(): boolean {
  const [show, setShow] = useState(loadSavedShowWinModal);
  useEffect(() => {
    setShow(loadSavedShowWinModal());
    return subscribeShowWinModal(setShow);
  }, []);
  return show;
}
