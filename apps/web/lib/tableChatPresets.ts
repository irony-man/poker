'use client';

import { useCallback, useEffect, useState } from 'react';

export const MAX_TABLE_CHAT_PRESETS = 12;
export const MAX_TABLE_CHAT_PRESET_CHARS = 60;

export const DEFAULT_TABLE_CHAT_PRESETS: readonly string[] = [
  'Nice hand',
  'GG',
  'All in?',
  'Unlucky',
  'Good luck!',
  'Well played',
] as const;

const ADMIN_KEY = 'pokr-admin-table-chat-presets';
const USER_KEY = 'pokr-user-table-chat-presets';
const PRESETS_EVENT = 'pokr-table-chat-presets';

export function normalizePresetList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const text = item.trim().slice(0, MAX_TABLE_CHAT_PRESET_CHARS);
    if (!text) continue;
    out.push(text);
    if (out.length >= MAX_TABLE_CHAT_PRESETS) break;
  }
  return out;
}

export function loadAdminTableChatPresets(): string[] {
  if (typeof window === 'undefined') return [...DEFAULT_TABLE_CHAT_PRESETS];
  try {
    const raw = window.localStorage.getItem(ADMIN_KEY);
    if (!raw) return [...DEFAULT_TABLE_CHAT_PRESETS];
    const parsed = normalizePresetList(JSON.parse(raw));
    return parsed.length > 0 ? parsed : [...DEFAULT_TABLE_CHAT_PRESETS];
  } catch {
    return [...DEFAULT_TABLE_CHAT_PRESETS];
  }
}

export function configureAdminTableChatPresets(raw: unknown): void {
  if (typeof window === 'undefined') return;
  const parsed = normalizePresetList(raw);
  const next = parsed.length > 0 ? parsed : [...DEFAULT_TABLE_CHAT_PRESETS];
  try {
    window.localStorage.setItem(ADMIN_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new CustomEvent(PRESETS_EVENT));
}

export function loadUserTableChatPresets(): string[] | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(USER_KEY);
    if (!raw) return null;
    const parsed = normalizePresetList(JSON.parse(raw));
    return parsed.length > 0 ? parsed : null;
  } catch {
    return null;
  }
}

export function saveUserTableChatPresets(presets: string[] | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!presets) {
      window.localStorage.removeItem(USER_KEY);
    } else {
      const cleaned = normalizePresetList(presets);
      if (cleaned.length === 0) {
        window.localStorage.removeItem(USER_KEY);
      } else {
        window.localStorage.setItem(USER_KEY, JSON.stringify(cleaned));
      }
    }
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new CustomEvent(PRESETS_EVENT));
}

export function useTableChatPresets() {
  const [adminPresets, setAdminPresets] = useState<string[]>(() => [
    ...DEFAULT_TABLE_CHAT_PRESETS,
  ]);
  const [userPresets, setUserPresets] = useState<string[] | null>(null);

  const sync = useCallback(() => {
    setAdminPresets(loadAdminTableChatPresets());
    setUserPresets(loadUserTableChatPresets());
  }, []);

  useEffect(() => {
    sync();
    const onStorage = (e: StorageEvent) => {
      if (e.key === ADMIN_KEY || e.key === USER_KEY) sync();
    };
    window.addEventListener(PRESETS_EVENT, sync);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(PRESETS_EVENT, sync);
      window.removeEventListener('storage', onStorage);
    };
  }, [sync]);

  const saveUser = useCallback((next: string[]) => {
    saveUserTableChatPresets(next);
  }, []);

  const resetToAdmin = useCallback(() => {
    saveUserTableChatPresets(null);
  }, []);

  const presets = userPresets && userPresets.length > 0 ? userPresets : adminPresets;

  return {
    presets,
    adminPresets,
    userPresets,
    isOverridden: userPresets !== null,
    saveUserPresets: saveUser,
    resetToAdminDefaults: resetToAdmin,
  };
}
