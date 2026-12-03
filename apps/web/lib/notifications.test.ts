import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NotificationDto } from '@poker/protocol';

vi.mock('@/lib/api/notifications', () => ({
  listNotifications: vi.fn(),
  markNotificationRead: vi.fn(async () => ({ ok: true, unreadCount: 0 })),
  markAllNotificationsRead: vi.fn(async () => ({ ok: true, updated: 1, unreadCount: 0 })),
  deleteNotification: vi.fn(async () => ({ ok: true, unreadCount: 0 })),
  fetchNotificationPreferences: vi.fn(async () => ({
    preferences: {
      social: { inApp: true, push: true },
      game: { inApp: true, push: true, yourTurn: false },
      system: { inApp: true, push: true },
    },
  })),
  updateNotificationPreferences: vi.fn(async (prefs: unknown) => ({ preferences: prefs })),
}));

import { countUnread, formatRelativeTime, upsertNotification, useNotifications } from './notifications';

function make(id: string, createdAt: string, readAt: string | null = null): NotificationDto {
  return {
    id,
    userId: 'u1',
    type: 'friend_request',
    category: 'social',
    title: `N${id}`,
    body: 'body',
    href: '/friends',
    actorUserId: 'u2',
    payload: {},
    readAt,
    createdAt,
  };
}

describe('notifications store helpers', () => {
  it('upserts newest-first without duplicates', () => {
    const a = make('1', '2026-01-01T00:00:00.000Z');
    const b = make('2', '2026-01-02T00:00:00.000Z');
    const out = upsertNotification([a], b);
    expect(out.map((n) => n.id)).toEqual(['2', '1']);
    const again = upsertNotification(out, { ...b, title: 'updated' });
    expect(again).toHaveLength(2);
    expect(again[0]?.title).toBe('updated');
  });

  it('counts unread', () => {
    expect(
      countUnread([make('1', '2026-01-01T00:00:00.000Z'), make('2', '2026-01-01T00:00:00.000Z', '2026-01-02T00:00:00.000Z')]),
    ).toBe(1);
  });

  it('formats relative times', () => {
    const now = new Date('2026-01-02T12:00:00.000Z').getTime();
    expect(formatRelativeTime('2026-01-02T11:59:30.000Z', now)).toBe('just now');
    expect(formatRelativeTime('2026-01-02T11:30:00.000Z', now)).toBe('30m ago');
    expect(formatRelativeTime('2026-01-01T12:00:00.000Z', now)).toBe('1d ago');
  });
});

describe('useNotifications store', () => {
  beforeEach(() => {
    useNotifications.getState().reset();
  });

  it('applies sync and created events with unread counts', () => {
    const a = make('1', '2026-01-01T00:00:00.000Z');
    useNotifications.getState().applySync([a], 1);
    expect(useNotifications.getState().unreadCount).toBe(1);

    const b = make('2', '2026-01-02T00:00:00.000Z');
    useNotifications.getState().applyCreated(b, 2);
    useNotifications.getState().applyCreated(b, 2);
    expect(useNotifications.getState().items.map((n) => n.id)).toEqual(['2', '1']);
    expect(useNotifications.getState().unreadCount).toBe(2);
  });

  it('marks read optimistically', async () => {
    const a = make('1', '2026-01-01T00:00:00.000Z');
    useNotifications.getState().applySync([a], 1);
    await useNotifications.getState().markRead('1', 'token');
    expect(useNotifications.getState().items[0]?.readAt).toBeTruthy();
    expect(useNotifications.getState().unreadCount).toBe(0);
  });

  it('marks all read and removes items', async () => {
    useNotifications.getState().applySync([make('1', '2026-01-01T00:00:00.000Z'), make('2', '2026-01-02T00:00:00.000Z')], 2);
    await useNotifications.getState().markAllRead('token');
    expect(useNotifications.getState().unreadCount).toBe(0);
    await useNotifications.getState().remove('1', 'token');
    expect(useNotifications.getState().items.map((n) => n.id)).toEqual(['2']);
  });
});
