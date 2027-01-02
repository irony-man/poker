'use client';

import {
  DEFAULT_TABLE_SOUND_URLS,
  TABLE_SOUND_KINDS,
  type TableSoundKind,
  type TableSoundsConfig,
} from '@/lib/api';

export const SFX_MUTE_STORAGE_KEY = 'poker:sfxMuted';
export const SFX_MUTE_EVENT = 'poker:sfxMuted';

const MUTE_KEY = SFX_MUTE_STORAGE_KEY;
const VOLUME_KEY = 'poker:sfxVolume';
const VOLUME_EVENT = 'poker:sfxVolume';

type SoundConfig = {
  enabled: boolean;
  urls: Record<TableSoundKind, string>;
};

let config: SoundConfig = {
  enabled: true,
  urls: { ...DEFAULT_TABLE_SOUND_URLS },
};

const elements = new Map<TableSoundKind, HTMLAudioElement>();
let audioUnlocked = false;

function mergeUrls(
  overrides?: Partial<Record<TableSoundKind, string>>,
): Record<TableSoundKind, string> {
  const urls = { ...DEFAULT_TABLE_SOUND_URLS };
  if (!overrides) return urls;
  for (const kind of TABLE_SOUND_KINDS) {
    if (kind in overrides) {
      const v = overrides[kind];
      urls[kind] = typeof v === 'string' ? v.trim() : urls[kind];
    }
  }
  return urls;
}

function getOrCreateAudio(kind: TableSoundKind, url: string): HTMLAudioElement | null {
  if (typeof window === 'undefined' || !url) return null;
  let el = elements.get(kind);
  if (!el) {
    el = new Audio();
    el.preload = 'auto';
    elements.set(kind, el);
  }
  if (el.getAttribute('data-src') !== url) {
    el.setAttribute('data-src', url);
    el.src = url;
    try {
      el.load();
    } catch {
      /* ignore */
    }
  }
  return el;
}

function playElement(el: HTMLAudioElement): void {
  el.currentTime = 0;
  const attempt = () => {
    void el.play().catch(() => {
      /* ignore autoplay restrictions */
    });
  };
  if (el.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
    attempt();
  } else {
    el.addEventListener('canplay', attempt, { once: true });
  }
}

/** Call once from a user gesture so table SFX can play on WebSocket events. */
export function unlockTableSounds(): void {
  if (typeof window === 'undefined' || audioUnlocked) return;
  audioUnlocked = true;
  for (const kind of TABLE_SOUND_KINDS) {
    const url = config.urls[kind];
    if (!url) continue;
    const el = getOrCreateAudio(kind, url);
    if (!el) continue;
    const volume = el.volume;
    el.volume = 0;
    void el
      .play()
      .then(() => {
        el.pause();
        el.currentTime = 0;
        el.volume = volume;
      })
      .catch(() => {
        el.volume = volume;
      });
  }
}

/** Apply site/admin sound config (enable + per-kind URLs). */
export function configureTableSounds(next: TableSoundsConfig | null | undefined): void {
  if (!next) {
    config = { enabled: true, urls: { ...DEFAULT_TABLE_SOUND_URLS } };
    return;
  }
  config = {
    enabled: next.enabled !== false,
    urls: mergeUrls(next.urls),
  };
  if (typeof window === 'undefined') return;
  for (const kind of TABLE_SOUND_KINDS) {
    const url = config.urls[kind];
    if (url) getOrCreateAudio(kind, url);
  }
}

export function isSfxMuted(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setSfxMuted(muted: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (muted) window.localStorage.setItem(MUTE_KEY, '1');
    else window.localStorage.removeItem(MUTE_KEY);
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new CustomEvent(SFX_MUTE_EVENT, { detail: muted }));
}

export function subscribeSfxMuted(listener: (muted: boolean) => void): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const onCustom = (event: Event) => {
    listener(Boolean((event as CustomEvent).detail));
  };
  const onStorage = (event: StorageEvent) => {
    if (event.key !== MUTE_KEY) return;
    listener(event.newValue === '1');
  };
  window.addEventListener(SFX_MUTE_EVENT, onCustom);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(SFX_MUTE_EVENT, onCustom);
    window.removeEventListener('storage', onStorage);
  };
}

function clampVolume(value: number): number {
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 1;
}

/** Table SFX volume from 0 to 1. */
export function loadSfxVolume(): number {
  if (typeof window === 'undefined') return 1;
  try {
    const raw = window.localStorage.getItem(VOLUME_KEY);
    return raw == null ? 1 : clampVolume(Number(raw));
  } catch {
    return 1;
  }
}

export function saveSfxVolume(volume: number): void {
  if (typeof window === 'undefined') return;
  const next = clampVolume(volume);
  try {
    window.localStorage.setItem(VOLUME_KEY, String(next));
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new CustomEvent(VOLUME_EVENT, { detail: next }));
}

export function subscribeSfxVolume(listener: (volume: number) => void): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const onCustom = (event: Event) => listener(clampVolume((event as CustomEvent<number>).detail));
  const onStorage = (event: StorageEvent) => {
    if (event.key === VOLUME_KEY) listener(loadSfxVolume());
  };
  window.addEventListener(VOLUME_EVENT, onCustom);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(VOLUME_EVENT, onCustom);
    window.removeEventListener('storage', onStorage);
  };
}

/** Play a table SFX sample. Soft-fails on autoplay / missing files. */
export function playSound(kind: TableSoundKind): void {
  if (typeof window === 'undefined') return;
  if (!config.enabled || isSfxMuted()) return;
  const volume = loadSfxVolume();
  if (volume <= 0) return;
  const url = config.urls[kind];
  if (!url) return;
  try {
    const el = getOrCreateAudio(kind, url);
    if (!el) return;
    el.volume = volume;
    playElement(el);
  } catch {
    /* ignore */
  }
}

/** @deprecated Prefer playSound with a specific kind. */
export function playTick(kind: 'deal' | 'action' | 'win' | 'error' = 'action'): void {
  if (kind === 'deal') playSound('deal');
  else if (kind === 'win') playSound('win');
  else if (kind === 'error') playSound('fold');
  else playSound('check');
}
