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
import { CreateGadhaBodySchema } from '@poker/protocol';
import type { User } from '../auth/auth.types.js';
import { publicErrorMessage } from '../common/public-error.js';
import { CurrentUser, SessionAuthGuard } from '../common/session-auth.guard.js';
import { GadhaRoomsService } from './gadha.service.js';

@Controller('api/gadha')
export class GadhaController {
  constructor(private readonly gadha: GadhaRoomsService) {}

  @Post()
  @UseGuards(SessionAuthGuard)
  create(@CurrentUser() user: User, @Body() body: unknown) {
    const parsed = CreateGadhaBodySchema.safeParse(body ?? {});
    if (!parsed.success) throw new BadRequestException({ error: parsed.error.message });
    const data = parsed.data;
    const bots = data.botSeats ? data.botSeats.length : Math.min(data.botCount, 3);
    let meta;
    try {
      meta = this.gadha.create({
        name: data.name,
        hostUserId: user.id,
        inviteCode: data.inviteCode,
        botCount: bots,
        botLevel: data.botLevel,
        botSeats: data.botSeats,
      });
    } catch (err) {
      const message = publicErrorMessage(err, 'Failed to create table');
      if (message.includes('already in use')) throw new ConflictException({ error: message });
      throw new BadRequestException({ error: message });
    }
    return {
      gadhaId: meta.id,
      inviteCode: meta.inviteCode,
      name: meta.name,
      maxSeats: meta.maxSeats,
      botLevel: meta.botLevel,
      botsAdded: bots,
    };
  }

  @Get('invite/:code')
  byInvite(@Param('code') code: string) {
    const room = this.gadha.getByInvite(code);
    if (!room) throw new NotFoundException({ error: 'Table not found' });
    return {
      gadhaId: room.meta.id,
      inviteCode: room.meta.inviteCode,
      name: room.meta.name,
      maxSeats: room.meta.maxSeats,
    };
  }

  @Get(':id/chat')
  chatList(@Param('id') id: string, @Query('limit') limit?: string) {
    const room = this.gadha.get(id);
    if (!room) throw new NotFoundException({ error: 'Table not found' });
    const n = limit ? Number(limit) : 80;
    return { messages: room.listChat(Number.isFinite(n) ? n : 80) };
  }
}
