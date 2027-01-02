/** In-game 2D / 3D perspective. Independent of Classic vs Stacked layout. */

export type TablePerspective = '2d' | '3d';

export const DEFAULT_TABLE_PERSPECTIVE: TablePerspective = '3d';
export const TABLE_PERSPECTIVE_STORAGE_KEY = 'pokr-table-perspective';
export const TABLE_PERSPECTIVE_EVENT = 'pokr-table-perspective';

export function clampTablePerspective(value: unknown): TablePerspective {
  return value === '2d' ? '2d' : DEFAULT_TABLE_PERSPECTIVE;
}

export function loadSavedTablePerspective(): TablePerspective {
  if (typeof window === 'undefined') return DEFAULT_TABLE_PERSPECTIVE;
  try {
    return clampTablePerspective(window.localStorage.getItem(TABLE_PERSPECTIVE_STORAGE_KEY));
  } catch {
    return DEFAULT_TABLE_PERSPECTIVE;
  }
}

export function saveTablePerspective(perspective: TablePerspective): void {
  const next = clampTablePerspective(perspective);
  try {
    window.localStorage.setItem(TABLE_PERSPECTIVE_STORAGE_KEY, next);
  } catch {
    /* quota / private mode */
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(TABLE_PERSPECTIVE_EVENT, { detail: next }));
  }
}

export function subscribeTablePerspective(
  listener: (perspective: TablePerspective) => void,
): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const onCustom = (event: Event) => {
    listener(clampTablePerspective((event as CustomEvent).detail));
  };
  const onStorage = (event: StorageEvent) => {
    if (event.key !== TABLE_PERSPECTIVE_STORAGE_KEY) return;
    listener(clampTablePerspective(event.newValue));
  };
  window.addEventListener(TABLE_PERSPECTIVE_EVENT, onCustom);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(TABLE_PERSPECTIVE_EVENT, onCustom);
    window.removeEventListener('storage', onStorage);
  };
}
