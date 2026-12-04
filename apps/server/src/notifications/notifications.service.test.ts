import { describe, expect, it, vi } from 'vitest';
import { IsNull, LessThan } from 'typeorm';
import type { NotificationEntity, NotificationPreferenceEntity } from '@poker/db';
import { NotificationsService, toNotificationDto } from './notifications.service.js';
import {
  isInAppEnabled,
  isPushEnabled,
  mergePreferences,
  sanitizeHref,
} from './notifications.types.js';
import { buildPushPayload } from './push.service.js';

function matches(row: Record<string, unknown>, where: Record<string, unknown>): boolean {
  for (const [key, cond] of Object.entries(where)) {
    const value = row[key];
    if (cond instanceof IsNull.constructor || (cond as { _type?: string })?._type === 'isNull') {
      if (value !== null && value !== undefined) return false;
      continue;
    }
    if ((cond as { _type?: string })?._type === 'lessThan') {
      const bound = (cond as unknown as LessThan<Date>).value as Date;
      if (!((value as Date) < bound)) return false;
      continue;
    }
    if (
      cond &&
      typeof cond === 'object' &&
      (cond as { _type?: string })._type === 'in' &&
      Array.isArray((cond as { value?: unknown }).value)
    ) {
      if (!((cond as { value: unknown[] }).value as unknown[]).includes(value)) return false;
      continue;
    }
    if (value !== cond) return false;
  }
  return true;
}

class FakeRepo<T extends Record<string, unknown>> {
  rows: T[] = [];
  create = (input: Partial<T>) => ({ ...input }) as T;
  save = async (row: T) => {
    const idx = this.rows.findIndex((r) => (r as { id?: string }).id === (row as { id?: string }).id);
    if (idx >= 0) this.rows[idx] = row;
    else this.rows.push(row);
    if (!(row as { createdAt?: Date }).createdAt) {
      (row as { createdAt: Date }).createdAt = new Date();
    }
    return row;
  };
  findOne = async ({ where }: { where: Record<string, unknown> }) =>
    this.rows.find((r) => matches(r, where)) ?? null;
  find = async (opts: {
    where: Record<string, unknown>;
    order?: Record<string, string>;
    take?: number;
    skip?: number;
    select?: Record<string, boolean>;
  }) => {
    let out = this.rows.filter((r) => matches(r, opts.where));
    if (opts.order?.createdAt === 'DESC') {
      out = [...out].sort(
        (a, b) =>
          ((b as { createdAt: Date }).createdAt?.getTime() ?? 0) -
          ((a as { createdAt: Date }).createdAt?.getTime() ?? 0),
      );
    }
    if (opts.skip) out = out.slice(opts.skip);
    if (opts.take) out = out.slice(0, opts.take);
    if (opts.select) {
      return out.map((r) => {
        const picked: Record<string, unknown> = {};
        for (const k of Object.keys(opts.select!)) picked[k] = r[k];
        return picked as T;
      });
    }
    return out;
  };
  count = async ({ where }: { where: Record<string, unknown> }) =>
    this.rows.filter((r) => matches(r, where)).length;
  update = async (where: Record<string, unknown>, patch: Partial<T>) => {
    let affected = 0;
    for (const row of this.rows) {
      if (matches(row, where)) {
        Object.assign(row, patch);
        affected += 1;
      }
    }
    return { affected };
  };
  delete = async (where: Record<string, unknown>) => {
    const before = this.rows.length;
    this.rows = this.rows.filter((r) => !matches(r, where));
    return { affected: before - this.rows.length };
  };
}

function makeService() {
  const notifRepo = new FakeRepo<NotificationEntity>();
  const prefRepo = new FakeRepo<NotificationPreferenceEntity>();
  const dataSource = {
    getRepository: (entity: unknown) =>
      entity === (globalThis as unknown as { __pref?: unknown }).__pref ? prefRepo : notifRepo,
  };
  // Distinguish repos by call order is fragile — instead key off entity name.
  const ds = {
    getRepository: (entity: { name?: string }) =>
      entity?.name === 'NotificationPreferenceEntity' ? prefRepo : notifRepo,
  };
  void dataSource;
  const realtime = {
    setNotificationsLoader: vi.fn(),
    sendToUser: vi.fn(),
    isUserConnected: vi.fn(() => false),
  };
  const push = {
    sendToUser: vi.fn(async () => ({ sent: 1, removed: 0 })),
  };
  const service = new NotificationsService(ds as never, realtime as never, push as never);
  return { service, notifRepo, prefRepo, realtime, push };
}

describe('notification preference helpers', () => {
  it('classifies analysis_ready and analysis_failed as game notifications', async () => {
    const { service } = makeService();
    await service.updatePreferences('user-1', { game: { inApp: true, push: false } });
    const ready = await service.notify('user-1', {
      type: 'analysis_ready',
      title: 'Analysis is ready',
      body: 'Your table review has finished.',
      href: '/analysis/table-1',
      dedupeKey: 'analysis_ready:t1',
    });
    expect(ready?.category).toBe('game');
    const failed = await service.notify('user-1', {
      type: 'analysis_failed',
      title: 'Analysis could not finish',
      body: 'Try again.',
      href: '/analysis/table-1',
      dedupeKey: 'analysis_failed:t1',
    });
    expect(failed?.category).toBe('game');
  });

  it('merges partial prefs with defaults', () => {
    const prefs = mergePreferences({ social: { inApp: false, push: true } });
    expect(prefs.social.inApp).toBe(false);
    expect(prefs.game).toEqual({ inApp: true, push: true, yourTurn: false });
    expect(prefs.system.push).toBe(true);
  });

  it('gates your_turn push behind the yourTurn toggle', () => {
    const prefs = mergePreferences(null);
    const input = { type: 'your_turn' as const, title: 'Your turn', body: 'Act now' };
    expect(isPushEnabled(prefs, input)).toBe(false);
    expect(isInAppEnabled(prefs, input)).toBe(false);
    const on = mergePreferences({ game: { inApp: true, push: true, yourTurn: true } });
    expect(isPushEnabled(on, input)).toBe(true);
  });

  it('sanitizes hrefs to internal paths only', () => {
    expect(sanitizeHref('/friends?tab=pending')).toBe('/friends?tab=pending');
    expect(sanitizeHref('https://evil.example/x')).toBeNull();
    expect(sanitizeHref('//evil.example')).toBeNull();
    expect(sanitizeHref(null)).toBeNull();
  });

  it('builds push payloads', () => {
    expect(buildPushPayload({ id: 'n1', title: 'Hi', body: 'Body', href: '/', type: 'welcome' })).toEqual({
      title: 'Hi',
      body: 'Body',
      href: '/',
      type: 'welcome',
      notificationId: 'n1',
    });
  });
});

describe('NotificationsService', () => {
  it('creates, lists, and marks notifications read', async () => {
    const { service, realtime } = makeService();
    const dto = await service.notify('user-1', {
      type: 'friend_request',
      title: 'Friend request',
      body: 'Alice wants to add you',
      href: '/friends?tab=pending',
      actorUserId: 'user-2',
      dedupeKey: 'friend_request:r1',
    });
    expect(dto?.title).toBe('Friend request');
    expect(dto?.readAt).toBeNull();
    expect(realtime.sendToUser).toHaveBeenCalledWith(
      'user-1',
      expect.objectContaining({ type: 'notification_created' }),
    );
    expect(await service.unreadCount('user-1')).toBe(1);

    const page = await service.list('user-1', { limit: 10 });
    expect(page.items).toHaveLength(1);
    expect(page.items[0]?.id).toBe(dto?.id);

    expect(await service.markRead('user-1', dto!.id)).toBe(true);
    expect(await service.unreadCount('user-1')).toBe(0);
    expect(await service.list('user-1', { unreadOnly: true })).toMatchObject({ items: [] });
  });

  it('dedupes on dedupeKey and skips self-actions', async () => {
    const { service, notifRepo } = makeService();
    const input = {
      type: 'friend_accepted' as const,
      title: 'Accepted',
      body: 'Now friends',
      dedupeKey: 'accepted:1',
    };
    await service.notify('user-1', input);
    await service.notify('user-1', input);
    expect(notifRepo.rows).toHaveLength(1);

    expect(
      await service.notify('user-1', { ...input, actorUserId: 'user-1', dedupeKey: 'self:1' }),
    ).toBeNull();
    expect(notifRepo.rows).toHaveLength(1);
  });

  it('respects inApp=false preference (no row, no WS)', async () => {
    const { service, notifRepo, realtime } = makeService();
    await service.updatePreferences('user-1', { social: { inApp: false, push: false } });
    const dto = await service.notify('user-1', {
      type: 'friend_request',
      title: 'Friend request',
      body: 'Hi',
    });
    expect(dto).toBeNull();
    expect(notifRepo.rows).toHaveLength(0);
    expect(realtime.sendToUser).not.toHaveBeenCalled();
  });

  it('sends your_turn push only when enabled and user offline', async () => {
    const { service, notifRepo, push, realtime } = makeService();
    await service.updatePreferences('user-1', { game: { inApp: true, push: true, yourTurn: true } });
    (realtime.isUserConnected as ReturnType<typeof vi.fn>).mockReturnValue(true);
    await service.notify('user-1', {
      type: 'your_turn',
      title: 'Your turn',
      body: 'Act',
      href: '/table/t1',
      dedupeKey: 'turn:t1:h1:user-1',
      pushOnly: true,
    });
    expect(push.sendToUser).not.toHaveBeenCalled();
    expect(notifRepo.rows).toHaveLength(0);

    (realtime.isUserConnected as ReturnType<typeof vi.fn>).mockReturnValue(false);
    await service.notify('user-1', {
      type: 'your_turn',
      title: 'Your turn',
      body: 'Act',
      href: '/table/t1',
      dedupeKey: 'turn:t1:h1:user-1',
      pushOnly: true,
    });
    // Same dedupe key still suppressed within the window by the offline call above? No —
    // the connected attempt returns before recording, so this one sends exactly once.
    expect(push.sendToUser).toHaveBeenCalledTimes(1);
    await service.notify('user-1', {
      type: 'your_turn',
      title: 'Your turn',
      body: 'Act',
      href: '/table/t1',
      dedupeKey: 'turn:t1:h1:user-1',
      pushOnly: true,
    });
    expect(push.sendToUser).toHaveBeenCalledTimes(1);
  });

  it('paginates with cursors and marks all read', async () => {
    const { service } = makeService();
    for (let i = 0; i < 5; i += 1) {
      await service.notify('user-1', {
        type: 'announcement',
        title: `News ${i}`,
        body: 'Body',
        dedupeKey: `news:${i}`,
      });
      // Ensure distinct createdAt ordering.
      await new Promise((r) => setTimeout(r, 2));
    }
    const first = await service.list('user-1', { limit: 2 });
    expect(first.items).toHaveLength(2);
    expect(first.nextCursor).toBeTruthy();
    const second = await service.list('user-1', { limit: 2, cursor: first.nextCursor! });
    expect(second.items).toHaveLength(2);
    expect(new Set([...first.items, ...second.items].map((n) => n.id)).size).toBe(4);

    expect(await service.markAllRead('user-1')).toBe(5);
    expect(await service.unreadCount('user-1')).toBe(0);
  });

  it('maps entities to DTOs', () => {
    const dto = toNotificationDto({
      id: 'n1',
      userId: 'u1',
      type: 'welcome',
      category: 'system',
      title: 'Welcome',
      body: 'Hi',
      href: '/',
      actorUserId: null,
      payload: {},
      dedupeKey: null,
      readAt: null,
      createdAt: new Date('2026-01-01T00:00:00Z'),
    } as NotificationEntity);
    expect(dto.createdAt).toBe('2026-01-01T00:00:00.000Z');
  });
});
