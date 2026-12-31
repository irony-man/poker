'use client';

import { create } from 'zustand';
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  type NotificationDto,
  type NotificationPreferences,
} from '@poker/protocol';
import {
  deleteNotification,
  fetchNotificationPreferences,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  updateNotificationPreferences,
} from '@/lib/api/notifications';

export type PushState = 'unknown' | 'unsupported' | 'denied' | 'unsubscribed' | 'subscribed';

interface NotificationsState {
  items: NotificationDto[];
  unreadCount: number;
  nextCursor: string | null;
  loaded: boolean;
  loading: boolean;
  preferences: NotificationPreferences;
  pushState: PushState;
  pushMessage: string | null;
  setPushState: (s: PushState) => void;
  setPushStatus: (s: PushState, message?: string | null) => void;
  applySync: (items: NotificationDto[], unreadCount: number) => void;
  applyCreated: (item: NotificationDto, unreadCount: number) => void;
  fetchInitial: (sessionToken: string) => Promise<void>;
  fetchMore: (sessionToken: string) => Promise<void>;
  markRead: (id: string, sessionToken: string) => Promise<void>;
  markAllRead: (sessionToken: string) => Promise<void>;
  remove: (id: string, sessionToken: string) => Promise<void>;
  loadPreferences: (sessionToken: string) => Promise<void>;
  savePreferences: (prefs: Partial<NotificationPreferences>, sessionToken: string) => Promise<void>;
  reset: () => void;
}

/** Pure upsert: newest first, dedupe by id. Exported for tests. */
export function upsertNotification(
  items: NotificationDto[],
  item: NotificationDto,
): NotificationDto[] {
  const without = items.filter((n) => n.id !== item.id);
  return [item, ...without].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function formatRelativeTime(iso: string, now = Date.now()): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '';
  const diff = Math.max(0, now - then);
  const min = Math.floor(diff / 60_000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function countUnread(items: NotificationDto[]): number {
  return items.filter((n) => !n.readAt).length;
}

export const useNotifications = create<NotificationsState>((set, get) => ({
  items: [],
  unreadCount: 0,
  nextCursor: null,
  loaded: false,
  loading: false,
  preferences: DEFAULT_NOTIFICATION_PREFERENCES,
  pushState: 'unknown',
  pushMessage: null,

  setPushState: (pushState) => set({ pushState }),
  setPushStatus: (pushState, pushMessage = null) => set({ pushState, pushMessage }),

  applySync: (items, unreadCount) =>
    set({
      items: [...items].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      unreadCount,
      loaded: true,
    }),

  applyCreated: (item, unreadCount) =>
    set((s) => ({ items: upsertNotification(s.items, item), unreadCount })),

  fetchInitial: async (sessionToken) => {
    if (get().loading) return;
    set({ loading: true });
    try {
      const data = await listNotifications({ sessionToken, limit: 30 });
      set({
        items: data.notifications,
        unreadCount: data.unreadCount,
        nextCursor: data.nextCursor,
        loaded: true,
      });
    } catch {
      /* badge stays as-is; panel shows retry via empty state */
    } finally {
      set({ loading: false });
    }
  },

  fetchMore: async (sessionToken) => {
    const { nextCursor, loading } = get();
    if (!nextCursor || loading) return;
    set({ loading: true });
    try {
      const data = await listNotifications({ sessionToken, limit: 30, cursor: nextCursor });
      set((s) => ({
        items: [...s.items, ...data.notifications.filter((n) => !s.items.some((i) => i.id === n.id))],
        unreadCount: data.unreadCount,
        nextCursor: data.nextCursor,
      }));
    } catch {
      /* ignore */
    } finally {
      set({ loading: false });
    }
  },

  markRead: async (id, sessionToken) => {
    const prev = get().items;
    const target = prev.find((n) => n.id === id);
    if (!target || target.readAt) return;
    const readAt = new Date().toISOString();
    set((s) => ({
      items: s.items.map((n) => (n.id === id ? { ...n, readAt } : n)),
      unreadCount: Math.max(0, s.unreadCount - 1),
    }));
    try {
      const res = await markNotificationRead(id, { sessionToken });
      set({ unreadCount: res.unreadCount });
    } catch {
      set({ items: prev, unreadCount: countUnread(prev) });
    }
  },

  markAllRead: async (sessionToken) => {
    const prev = get().items;
    const readAt = new Date().toISOString();
    set((s) => ({
      items: s.items.map((n) => (n.readAt ? n : { ...n, readAt })),
      unreadCount: 0,
    }));
    try {
      await markAllNotificationsRead({ sessionToken });
    } catch {
      set({ items: prev, unreadCount: countUnread(prev) });
    }
  },

  remove: async (id, sessionToken) => {
    const prev = get().items;
    const wasUnread = prev.find((n) => n.id === id && !n.readAt);
    set((s) => ({
      items: s.items.filter((n) => n.id !== id),
      unreadCount: wasUnread ? Math.max(0, s.unreadCount - 1) : s.unreadCount,
    }));
    try {
      const res = await deleteNotification(id, { sessionToken });
      set({ unreadCount: res.unreadCount });
    } catch {
      set({ items: prev, unreadCount: countUnread(prev) });
    }
  },

  loadPreferences: async (sessionToken) => {
    try {
      const data = await fetchNotificationPreferences({ sessionToken });
      set({ preferences: data.preferences });
    } catch {
      /* keep defaults */
    }
  },

  savePreferences: async (prefs, sessionToken) => {
    const merged: NotificationPreferences = {
      social: { ...get().preferences.social, ...(prefs.social ?? {}) },
      game: { ...get().preferences.game, ...(prefs.game ?? {}) },
      system: { ...get().preferences.system, ...(prefs.system ?? {}) },
    };
    set({ preferences: merged });
    try {
      const data = await updateNotificationPreferences(merged, { sessionToken });
      set({ preferences: data.preferences });
    } catch {
      /* optimistic value kept; next load reconciles */
    }
  },

  reset: () =>
    set({
      items: [],
      unreadCount: 0,
      nextCursor: null,
      loaded: false,
      loading: false,
      preferences: DEFAULT_NOTIFICATION_PREFERENCES,
      pushState: 'unknown',
      pushMessage: null,
    }),
}));
