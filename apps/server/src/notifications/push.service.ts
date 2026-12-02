import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { PushSubscriptionEntity } from '@poker/db';
import { nanoid } from 'nanoid';
import { DataSource, Repository } from 'typeorm';
import { sendNotification, setVapidDetails } from 'web-push';

export interface PushPayload {
  title: string;
  body: string;
  href: string | null;
  type: string;
  notificationId: string;
}

export function buildPushPayload(input: {
  id: string;
  title: string;
  body: string;
  href: string | null;
  type: string;
}): PushPayload {
  return {
    title: input.title,
    body: input.body,
    href: input.href,
    type: input.type,
    notificationId: input.id,
  };
}

/** Web Push sender (VAPID). Disabled with a warning when VAPID keys are unset, like MailService without SMTP. */
@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);
  private readonly enabled: boolean;
  private readonly publicKey: string | null;

  constructor(
    private readonly config: ConfigService,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {
    const pub = this.config.get<string>('WEB_PUSH_VAPID_PUBLIC_KEY')?.trim();
    const priv = this.config.get<string>('WEB_PUSH_VAPID_PRIVATE_KEY')?.trim();
    const subject =
      this.config.get<string>('WEB_PUSH_SUBJECT')?.trim() || 'mailto:no-reply@pokr.site';
    this.publicKey = pub || null;
    this.enabled = Boolean(pub && priv);
    if (this.enabled) {
      setVapidDetails(subject, pub!, priv!);
    } else {
      this.logger.warn('Web Push disabled: WEB_PUSH_VAPID_PUBLIC_KEY / WEB_PUSH_VAPID_PRIVATE_KEY not set');
    }
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  vapidPublicKey(): string | null {
    return this.publicKey;
  }

  private repo(): Repository<PushSubscriptionEntity> {
    return this.dataSource.getRepository(PushSubscriptionEntity);
  }

  async subscribe(
    userId: string,
    input: { endpoint: string; p256dh: string; auth: string; userAgent?: string },
  ): Promise<PushSubscriptionEntity> {
    const repo = this.repo();
    const existing = await repo.findOne({ where: { endpoint: input.endpoint } });
    if (existing) {
      existing.userId = userId;
      existing.p256dh = input.p256dh;
      existing.auth = input.auth;
      existing.userAgent = input.userAgent ?? existing.userAgent;
      return repo.save(existing);
    }
    return repo.save(
      repo.create({
        id: nanoid(12),
        userId,
        endpoint: input.endpoint,
        p256dh: input.p256dh,
        auth: input.auth,
        userAgent: input.userAgent ?? null,
      }),
    );
  }

  async unsubscribe(userId: string, endpoint: string): Promise<void> {
    await this.repo().delete({ userId, endpoint });
  }

  async listForUser(userId: string): Promise<PushSubscriptionEntity[]> {
    return this.repo().find({ where: { userId } });
  }

  /** Send to all of a user's devices. Removes dead (404/410) subscriptions. Never throws. */
  async sendToUser(userId: string, payload: PushPayload): Promise<{ sent: number; removed: number }> {
    if (!this.enabled) return { sent: 0, removed: 0 };
    let subs: PushSubscriptionEntity[] = [];
    try {
      subs = await this.listForUser(userId);
    } catch (err) {
      this.logger.error(`Push subscription lookup failed for ${userId}`, err as Error);
      return { sent: 0, removed: 0 };
    }
    let sent = 0;
    let removed = 0;
    const body = JSON.stringify(payload);
    await Promise.all(
      subs.map(async (sub) => {
        try {
          await sendNotification(
            { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
            body,
          );
          sent += 1;
        } catch (err) {
          const status = (err as { statusCode?: number })?.statusCode;
          if (status === 404 || status === 410) {
            removed += 1;
            await this.repo().delete({ id: sub.id }).catch(() => undefined);
          } else {
            this.logger.warn(`Web Push send failed (${status ?? 'unknown'}) for subscription ${sub.id}`);
          }
        }
      }),
    );
    return { sent, removed };
  }
}
