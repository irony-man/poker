import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpException,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { SendDmBodySchema } from '@poker/protocol';
import { Throttle } from '@nestjs/throttler';
import type { User } from '../auth/auth.types.js';
import { CurrentUser, SessionAuthGuard } from '../common/session-auth.guard.js';
import { publicErrorMessage } from '../common/public-error.js';
import { DmsService } from './dms.service.js';

function rethrowOrBadRequest(err: unknown, fallback: string): never {
  if (err instanceof HttpException) throw err;
  throw new BadRequestException({ error: publicErrorMessage(err, fallback) });
}

@Controller('api/dms')
@UseGuards(SessionAuthGuard)
export class DmsController {
  constructor(private readonly dms: DmsService) {}

  @Get()
  async list(@CurrentUser() user: User) {
    return { conversations: await this.dms.listConversations(user.id) };
  }

  @Get(':peerUserId')
  async thread(
    @CurrentUser() user: User,
    @Param('peerUserId') peerUserId: string,
    @Query('before') before?: string,
    @Query('limit') limitRaw?: string,
  ) {
    try {
      const limit = limitRaw ? Number(limitRaw) : undefined;
      return await this.dms.getThread(user.id, peerUserId, {
        before: before || undefined,
        limit: Number.isFinite(limit) ? limit : undefined,
      });
    } catch (err) {
      rethrowOrBadRequest(err, 'Failed to load messages');
    }
  }

  @Post(':peerUserId')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async send(
    @CurrentUser() user: User,
    @Param('peerUserId') peerUserId: string,
    @Body() body: unknown,
  ) {
    const parsed = SendDmBodySchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ error: 'Invalid message' });
    }
    try {
      return await this.dms.sendMessage(user.id, peerUserId, parsed.data.text);
    } catch (err) {
      rethrowOrBadRequest(err, 'Failed to send message');
    }
  }

  @Post(':peerUserId/read')
  async markRead(@CurrentUser() user: User, @Param('peerUserId') peerUserId: string) {
    try {
      return await this.dms.markRead(user.id, peerUserId);
    } catch (err) {
      rethrowOrBadRequest(err, 'Failed to mark read');
    }
  }
}
