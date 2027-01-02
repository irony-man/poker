export const DEFAULT_CARD_THEME_ID = 'classic';

const CARD_THEME_KEY = 'pokr-card-theme-id';
const CARD_THEME_EVENT = 'pokr-card-theme';

export function loadSavedCardThemeId(): string {
  try {
    const raw = localStorage.getItem(CARD_THEME_KEY);
    if (raw && raw.trim()) return raw.trim().slice(0, 64);
  } catch {
    /* ignore */
  }
  return DEFAULT_CARD_THEME_ID;
}

export function saveCardThemeId(id: string): void {
  const next = id.trim().slice(0, 64) || DEFAULT_CARD_THEME_ID;
  try {
    localStorage.setItem(CARD_THEME_KEY, next);
  } catch {
    /* ignore */
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CARD_THEME_EVENT, { detail: next }));
  }
}

export function subscribeCardThemeId(listener: (id: string) => void): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const onCustom = (event: Event) => listener((event as CustomEvent<string>).detail);
  const onStorage = (event: StorageEvent) => {
    if (event.key === CARD_THEME_KEY) listener(loadSavedCardThemeId());
  };
  window.addEventListener(CARD_THEME_EVENT, onCustom);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(CARD_THEME_EVENT, onCustom);
    window.removeEventListener('storage', onStorage);
  };
}
