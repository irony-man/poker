import type { NotificationDto, NotificationPreferences } from '@poker/protocol';
import { authedFetch, type AuthOptions } from './client';

export type { NotificationDto, NotificationPreferences };

export async function listNotifications(
  options: AuthOptions & { cursor?: string; limit?: number; unreadOnly?: boolean },
) {
  const params = new URLSearchParams();
  if (options.cursor) params.set('cursor', options.cursor);
  if (options.limit) params.set('limit', String(options.limit));
  if (options.unreadOnly) params.set('unreadOnly', '1');
  const qs = params.toString();
  return authedFetch(`/api/notifications${qs ? `?${qs}` : ''}`, { ...options, silent: true }) as Promise<{
    notifications: NotificationDto[];
    nextCursor: string | null;
    unreadCount: number;
  }>;
}

export async function fetchUnreadCount(options: AuthOptions) {
  return authedFetch('/api/notifications/unread-count', { ...options, silent: true }) as Promise<{
    unreadCount: number;
  }>;
}

export async function markNotificationRead(id: string, options: AuthOptions) {
  return authedFetch(`/api/notifications/${encodeURIComponent(id)}/read`, {
    ...options,
    method: 'PATCH',
    body: {},
    silent: true,
  }) as Promise<{ ok: boolean; unreadCount: number }>;
}

export async function markAllNotificationsRead(options: AuthOptions) {
  return authedFetch('/api/notifications/read-all', {
    ...options,
    method: 'POST',
    body: {},
    silent: true,
  }) as Promise<{ ok: boolean; updated: number; unreadCount: number }>;
}

export async function deleteNotification(id: string, options: AuthOptions) {
  return authedFetch(`/api/notifications/${encodeURIComponent(id)}`, {
    ...options,
    method: 'DELETE',
    silent: true,
  }) as Promise<{ ok: boolean; unreadCount: number }>;
}

export async function fetchNotificationPreferences(options: AuthOptions) {
  return authedFetch('/api/notifications/preferences', { ...options, silent: true }) as Promise<{
    preferences: NotificationPreferences;
  }>;
}

export async function updateNotificationPreferences(
  preferences: Partial<NotificationPreferences>,
  options: AuthOptions,
) {
  return authedFetch('/api/notifications/preferences', {
    ...options,
    method: 'PATCH',
    body: preferences,
    silent: true,
  }) as Promise<{ preferences: NotificationPreferences }>;
}

export async function fetchVapidPublicKey(options: AuthOptions) {
  return authedFetch('/api/notifications/push/vapid-public-key', {
    ...options,
    silent: true,
  }) as Promise<{ publicKey: string | null; enabled: boolean }>;
}

export async function subscribePush(
  subscription: { endpoint: string; keys: { p256dh: string; auth: string } },
  options: AuthOptions,
) {
  return authedFetch('/api/notifications/push/subscribe', {
    ...options,
    method: 'POST',
    body: { ...subscription, userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : undefined },
    silent: true,
  }) as Promise<{ ok: boolean; id: string }>;
}

export async function unsubscribePush(endpoint: string, options: AuthOptions) {
  return authedFetch('/api/notifications/push/subscribe', {
    ...options,
    method: 'DELETE',
    body: { endpoint },
    silent: true,
  }) as Promise<{ ok: boolean }>;
}
