import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import type { User } from '../auth/auth.types.js';
import { CurrentUser, SessionAuthGuard } from '../common/session-auth.guard.js';
import { NotificationsService } from './notifications.service.js';
import {
  PushSubscribeBodySchema,
  PushUnsubscribeBodySchema,
  UpdatePreferencesBodySchema,
} from './notifications.types.js';
import { PushService } from './push.service.js';

@Controller('api/notifications')
@UseGuards(SessionAuthGuard)
export class NotificationsController {
  constructor(
    private readonly notifications: NotificationsService,
    private readonly push: PushService,
  ) {}

  @Get()
  async list(
    @CurrentUser() user: User,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: string,
    @Query('unreadOnly') unreadOnly?: string,
  ) {
    const parsedLimit = limit ? Number(limit) : undefined;
    const [result, unreadCount] = await Promise.all([
      this.notifications.list(user.id, {
        cursor: cursor || undefined,
        limit: Number.isFinite(parsedLimit) ? parsedLimit : undefined,
        unreadOnly: unreadOnly === '1' || unreadOnly === 'true',
      }),
      this.notifications.unreadCount(user.id),
    ]);
    return { notifications: result.items, nextCursor: result.nextCursor, unreadCount };
  }

  @Get('unread-count')
  async unread(@CurrentUser() user: User) {
    return { unreadCount: await this.notifications.unreadCount(user.id) };
  }

  @Get('preferences')
  async getPreferences(@CurrentUser() user: User) {
    return { preferences: await this.notifications.getPreferences(user.id) };
  }

  @Patch('preferences')
  async updatePreferences(@CurrentUser() user: User, @Body() body: unknown) {
    const parsed = UpdatePreferencesBodySchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException({ error: 'Invalid preferences' });
    return { preferences: await this.notifications.updatePreferences(user.id, parsed.data) };
  }

  @Patch(':id/read')
  async markRead(@CurrentUser() user: User, @Param('id') id: string) {
    const ok = await this.notifications.markRead(user.id, id);
    if (!ok) {
      // Already read is fine — only 404 when it doesn't exist for this user.
      const { items } = await this.notifications.list(user.id, { limit: 100 });
      if (!items.some((n) => n.id === id)) throw new NotFoundException({ error: 'Notification not found' });
    }
    return { ok: true, unreadCount: await this.notifications.unreadCount(user.id) };
  }

  @Post('read-all')
  async markAllRead(@CurrentUser() user: User) {
    const updated = await this.notifications.markAllRead(user.id);
    return { ok: true, updated, unreadCount: 0 };
  }

  @Delete(':id')
  async remove(@CurrentUser() user: User, @Param('id') id: string) {
    const ok = await this.notifications.delete(user.id, id);
    if (!ok) throw new NotFoundException({ error: 'Notification not found' });
    return { ok: true, unreadCount: await this.notifications.unreadCount(user.id) };
  }

  @Get('push/vapid-public-key')
  vapidPublicKey() {
    return { publicKey: this.push.vapidPublicKey(), enabled: this.push.isEnabled() };
  }

  @Post('push/subscribe')
  async subscribe(@CurrentUser() user: User, @Body() body: unknown, @Req() req: Request) {
    const parsed = PushSubscribeBodySchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException({ error: 'Invalid push subscription' });
    const sub = await this.push.subscribe(user.id, {
      endpoint: parsed.data.endpoint,
      p256dh: parsed.data.keys.p256dh,
      auth: parsed.data.keys.auth,
      userAgent: parsed.data.userAgent ?? req.header('user-agent') ?? undefined,
    });
    return { ok: true, id: sub.id };
  }

  @Delete('push/subscribe')
  async unsubscribe(@CurrentUser() user: User, @Body() body: unknown) {
    const parsed = PushUnsubscribeBodySchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException({ error: 'Invalid push subscription' });
    await this.push.unsubscribe(user.id, parsed.data.endpoint);
    return { ok: true };
  }
}
