import { Injectable, Logger, OnModuleInit, Optional } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import {
  NotificationEntity,
  NotificationPreferenceEntity,
  type NotificationPreferences,
} from '@poker/db';
import { nanoid } from 'nanoid';
import { DataSource, In, IsNull, LessThan, Repository } from 'typeorm';
import { RealtimeService } from '../realtime/realtime.service.js';
import { PushService, buildPushPayload } from './push.service.js';
import {
  NOTIFICATION_CATEGORY,
  isInAppEnabled,
  isPushEnabled,
  mergePreferences,
  sanitizeHref,
  type NotificationDto,
  type NotificationPreferencesPatch,
  type NotifyInput,
} from './notifications.types.js';

export const NOTIFICATIONS_PER_USER_CAP = 200;
export const NOTIFICATION_RETENTION_MS = 90 * 24 * 60 * 60 * 1000;

export function toNotificationDto(row: NotificationEntity): NotificationDto {
  return {
    id: row.id,
    userId: row.userId,
    type: row.type,
    category: row.category,
    title: row.title,
    body: row.body,
    href: row.href,
    actorUserId: row.actorUserId,
    payload: row.payload ?? {},
    readAt: row.readAt ? row.readAt.toISOString() : null,
    createdAt: row.createdAt ? row.createdAt.toISOString() : new Date().toISOString(),
  };
}

function encodeCursor(row: NotificationEntity): string {
  return Buffer.from(`${row.createdAt.toISOString()}|${row.id}`, 'utf8').toString('base64url');
}

function decodeCursor(cursor: string): { createdAt: Date; id: string } | null {
  try {
    const raw = Buffer.from(cursor, 'base64url').toString('utf8');
    const sep = raw.lastIndexOf('|');
    if (sep < 0) return null;
    const createdAt = new Date(raw.slice(0, sep));
    if (Number.isNaN(createdAt.getTime())) return null;
    return { createdAt, id: raw.slice(sep + 1) };
  } catch {
    return null;
  }
}

@Injectable()
export class NotificationsService implements OnModuleInit {
  private readonly logger = new Logger(NotificationsService.name);
  /** In-memory dedupe for push-only alerts (e.g. your_turn once per hand). */
  private readonly recentPushKeys = new Map<string, number>();

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly realtime: RealtimeService,
    @Optional() private readonly push?: PushService,
  ) {}

  onModuleInit(): void {
    this.realtime.setNotificationsLoader(async (userId) => {
      const [items, unreadCount] = await Promise.all([
        this.list(userId, { limit: 30 }),
        this.unreadCount(userId),
      ]);
      return { type: 'notifications_sync', notifications: items.items, unreadCount };
    });
  }

  private repo(): Repository<NotificationEntity> {
    return this.dataSource.getRepository(NotificationEntity);
  }

  private prefRepo(): Repository<NotificationPreferenceEntity> {
    return this.dataSource.getRepository(NotificationPreferenceEntity);
  }

  async getPreferences(userId: string): Promise<NotificationPreferences> {
    try {
      const row = await this.prefRepo().findOne({ where: { userId } });
      return mergePreferences(row?.prefs);
    } catch {
      return mergePreferences(null);
    }
  }

  async updatePreferences(
    userId: string,
    patch: NotificationPreferencesPatch,
  ): Promise<NotificationPreferences> {
    const current = await this.getPreferences(userId);
    const next = mergePreferences({
      social: { ...current.social, ...(patch.social ?? {}) },
      game: { ...current.game, ...(patch.game ?? {}) },
      system: { ...current.system, ...(patch.system ?? {}) },
    });
    const repo = this.prefRepo();
    const existing = await repo.findOne({ where: { userId } });
    if (existing) {
      existing.prefs = next;
      await repo.save(existing);
    } else {
      await repo.save(repo.create({ userId, prefs: next }));
    }
    return next;
  }

  async unreadCount(userId: string): Promise<number> {
    return this.repo().count({ where: { userId, readAt: IsNull() } });
  }

  async list(
    userId: string,
    opts: { cursor?: string; limit?: number; unreadOnly?: boolean } = {},
  ): Promise<{ items: NotificationDto[]; nextCursor: string | null }> {
    const limit = Math.min(100, Math.max(1, opts.limit ?? 30));
    const cursor = opts.cursor ? decodeCursor(opts.cursor) : null;
    const where: Record<string, unknown> = { userId };
    if (opts.unreadOnly) where.readAt = IsNull();
    if (cursor) where.createdAt = LessThan(cursor.createdAt);
    const rows = await this.repo().find({
      where,
      order: { createdAt: 'DESC' },
      take: limit + 1,
    });
    const page = rows.slice(0, limit);
    return {
      items: page.map(toNotificationDto),
      nextCursor: rows.length > limit && page.length > 0 ? encodeCursor(page[page.length - 1]!) : null,
    };
  }

  /**
   * Create (or refresh, on dedupeKey) a notification and deliver it.
   * Fire-and-forget safe: delivery failures are logged, never thrown to callers.
   */
  async notify(userId: string, input: NotifyInput): Promise<NotificationDto | null> {
    try {
      if (!userId) return null;
      if (input.actorUserId && input.actorUserId === userId) return null;
      const prefs = await this.getPreferences(userId);
      const inApp = isInAppEnabled(prefs, input);
      const pushWanted = this.push ? isPushEnabled(prefs, input) : false;

      // Push-only notifications (your_turn) are not persisted as history rows.
      if (!inApp) {
        if (pushWanted && this.push) {
          // Your-turn push only reaches users with no live socket (closed tab).
          // Check connectivity before recording the dedupe key, so a suppressed
          // (connected) attempt does not block a later offline one in the same hand.
          const shouldSend =
            input.type !== 'your_turn' || !this.realtime.isUserConnected(userId);
          if (shouldSend) {
            if (input.dedupeKey) {
              const key = `${userId}:${input.dedupeKey}`;
              const now = Date.now();
              for (const [k, at] of this.recentPushKeys) {
                if (now - at > 30 * 60 * 1000) this.recentPushKeys.delete(k);
              }
              if (this.recentPushKeys.has(key)) return null;
              this.recentPushKeys.set(key, now);
            }
            const payload = buildPushPayload({
              id: input.dedupeKey ?? nanoid(12),
              title: input.title,
              body: input.body,
              href: sanitizeHref(input.href),
              type: input.type,
            });
            void this.push.sendToUser(userId, payload).catch(() => undefined);
          }
        }
        return null;
      }

      const repo = this.repo();
      let row: NotificationEntity | null = null;
      const dedupeKey = input.dedupeKey?.slice(0, 256) || null;
      if (dedupeKey) {
        row = await repo.findOne({ where: { userId, dedupeKey } });
      }
      if (row) {
        row.title = input.title.slice(0, 200);
        row.body = input.body.slice(0, 1000);
        row.href = sanitizeHref(input.href);
        row.payload = input.payload ?? {};
        row.readAt = null;
        // Refresh recency by re-stamping via save of a new createdAt is not possible
        // with CreateDateColumn; keep original timestamp to avoid churn.
        row = await repo.save(row);
      } else {
        row = await repo.save(
          repo.create({
            id: nanoid(12),
            userId,
            type: input.type,
            category: NOTIFICATION_CATEGORY[input.type],
            title: input.title.slice(0, 200),
            body: input.body.slice(0, 1000),
            href: sanitizeHref(input.href),
            actorUserId: input.actorUserId ?? null,
            payload: input.payload ?? {},
            dedupeKey,
            readAt: null,
          }),
        );
      }

      const dto = toNotificationDto(row);
      const unread = await this.unreadCount(userId).catch(() => 0);
      this.realtime.sendToUser(userId, {
        type: 'notification_created',
        notification: dto,
        unreadCount: unread,
      });
      if (pushWanted && this.push) {
        if (input.type !== 'your_turn' || !this.realtime.isUserConnected(userId)) {
          void this.push
            .sendToUser(userId, buildPushPayload(dto))
            .catch((err) => this.logger.warn(`Push failed for ${userId}: ${String(err)}`));
        }
      }
      void this.prune(userId).catch(() => undefined);
      return dto;
    } catch (err) {
      this.logger.error(`notify failed for ${userId} (${input.type})`, err as Error);
      return null;
    }
  }

  async notifyMany(userIds: Iterable<string>, input: NotifyInput): Promise<void> {
    const unique = [...new Set(userIds)].filter(Boolean);
    // Batched fan-out (e.g. announcements) — sequential batches avoid DB/push stampedes.
    const BATCH = 100;
    for (let i = 0; i < unique.length; i += BATCH) {
      await Promise.all(unique.slice(i, i + BATCH).map((id) => this.notify(id, input)));
    }
  }

  async markRead(userId: string, id: string): Promise<boolean> {
    const res = await this.repo().update({ id, userId, readAt: IsNull() }, { readAt: new Date() });
    return (res.affected ?? 0) > 0;
  }

  async markAllRead(userId: string): Promise<number> {
    const res = await this.repo().update({ userId, readAt: IsNull() }, { readAt: new Date() });
    return res.affected ?? 0;
  }

  async delete(userId: string, id: string): Promise<boolean> {
    const res = await this.repo().delete({ id, userId });
    return (res.affected ?? 0) > 0;
  }

  /** Keep newest CAP rows and drop anything older than retention window. */
  async prune(userId: string): Promise<void> {
    const repo = this.repo();
    const cutoff = new Date(Date.now() - NOTIFICATION_RETENTION_MS);
    await repo.delete({ userId, createdAt: LessThan(cutoff) });
    const rows = await repo.find({
      where: { userId },
      order: { createdAt: 'DESC' },
      skip: NOTIFICATIONS_PER_USER_CAP,
      select: { id: true },
    });
    if (rows.length > 0) {
      await repo.delete({ id: In(rows.map((r) => r.id)) });
    }
  }
}
