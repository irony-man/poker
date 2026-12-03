import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import type { User } from '../auth/auth.types.js';
import { CurrentUser, SessionAuthGuard } from '../common/session-auth.guard.js';
import { publicErrorMessage } from '../common/public-error.js';
import { CreateTeenpattiBodySchema } from './teenpatti.schema.js';
import { TeenpattiRoomsService } from './teenpatti.service.js';

@Controller('api/teenpatti')
export class TeenpattiController {
  constructor(private readonly teenpatti: TeenpattiRoomsService) {}

  @Post()
  @UseGuards(SessionAuthGuard)
  create(@CurrentUser() user: User, @Body() body: unknown) {
    const parsed = CreateTeenpattiBodySchema.safeParse(body ?? {});
    if (!parsed.success) throw new BadRequestException({ error: parsed.error.message });
    const d = parsed.data;
    try {
      const meta = this.teenpatti.create({
        name: d.name,
        hostUserId: user.id,
        boot: d.boot,
        inviteCode: d.inviteCode,
        botCount: d.botCount,
        botDifficulty: d.botDifficulty,
      });
      return {
        teenpattiId: meta.id,
        inviteCode: meta.inviteCode,
        name: meta.name,
        boot: meta.boot,
        maxSeats: meta.maxSeats,
        botsAdded: d.botCount,
      };
    } catch (err) {
      const message = publicErrorMessage(err, 'Failed to create table');
      if (message.includes('already in use')) throw new ConflictException({ error: message });
      throw new BadRequestException({ error: message });
    }
  }

  @Get('invite/:code')
  byInvite(@Param('code') code: string) {
    const room = this.teenpatti.getByInvite(code);
    if (!room) throw new NotFoundException({ error: 'Table not found' });
    return {
      teenpattiId: room.meta.id,
      inviteCode: room.meta.inviteCode,
      name: room.meta.name,
      boot: room.meta.boot,
      maxSeats: room.meta.maxSeats,
    };
  }

  @Get(':id/chat')
  chatList(@Param('id') id: string, @Query('limit') limit?: string) {
    const room = this.teenpatti.get(id);
    if (!room) throw new NotFoundException({ error: 'Table not found' });
    const n = limit ? Number(limit) : 80;
    return { messages: room.listChat(Number.isFinite(n) ? n : 80) };
  }
}
