import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  ForbiddenException,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  CourtpieceAddBotBodySchema,
  CourtpieceRulesPatchSchema,
  CourtpieceRulesVariantSchema,
  CreateCourtpieceBodySchema,
} from '@poker/protocol';
import { SiteConfigService } from '../site-config/site-config.service.js';
import type { User } from '../auth/auth.types.js';
import { CurrentUser, SessionAuthGuard } from '../common/session-auth.guard.js';
import { FriendsService } from '../friends/friends.service.js';
import { CourtpieceRoomsService } from './courtpiece.service.js';
import { publicErrorMessage } from '../common/public-error.js';

@Controller('api/courtpiece')
export class CourtpieceController {
  constructor(
    private readonly courtpiece: CourtpieceRoomsService,
    private readonly friends: FriendsService,
    private readonly site: SiteConfigService,
  ) {}

  @Post()
  @UseGuards(SessionAuthGuard)
  async create(@CurrentUser() user: User, @Body() body: unknown) {
    const parsed = CreateCourtpieceBodySchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ error: parsed.error.message });
    }
    const d = parsed.data;
    const bots = d.botSeats ? d.botSeats.length : Math.min(d.botCount, 3);
    let meta;
    try {
      meta = this.courtpiece.create({
        name: d.name,
        hostUserId: user.id,
        rulesVariant: d.rulesVariant,
        inviteCode: d.inviteCode,
        botCount: bots,
        matchLength: d.matchLength,
        stakePerDeal: d.stakePerDeal,
        turnTimeMs: d.turnSeconds === undefined ? undefined : d.turnSeconds * 1000,
        botDifficulty: d.botDifficulty,
        visibility: d.visibility,
        botSeats: d.botSeats,
      });
    } catch (err) {
      const message = publicErrorMessage(err, 'Failed to create board');
      if (message.includes('already in use')) {
        throw new ConflictException({ error: message });
      }
      throw new BadRequestException({ error: message });
    }

    let inviteCount = 0;
    if (d.inviteFriendIds.length > 0) {
      const invites = await this.friends.createFriendInvites(user.id, d.inviteFriendIds, {
        kind: 'courtpiece',
        courtpieceId: meta.id,
        inviteCode: meta.inviteCode,
      });
      inviteCount = invites.length;
    }

    return {
      courtpieceId: meta.id,
      inviteCode: meta.inviteCode,
      name: meta.name,
      maxSeats: meta.maxSeats,
      rulesVariant: meta.rulesVariant,
      botsAdded: bots,
      inviteCount,
    };
  }

  /** Open public tables for the hub list (?variant=single_sir|double_sir|…). */
  @Get('public')
  listPublic(@Query('variant') variant?: string) {
    const v = variant ? CourtpieceRulesVariantSchema.safeParse(variant) : null;
    return this.courtpiece.listPublic(v?.success ? v.data : undefined);
  }

  @Get('stats/me')
  @UseGuards(SessionAuthGuard)
  stats(@CurrentUser() user: User) {
    return this.courtpiece.stats(user.id);
  }

  @Get('history')
  @UseGuards(SessionAuthGuard)
  async history(@CurrentUser() user: User, @Query('limit') limit?: string) {
    const n = limit ? Number(limit) : 30;
    return { matches: await this.courtpiece.listHistory(user.id, Number.isFinite(n) ? n : 30) };
  }

  @Get('history/:matchId')
  @UseGuards(SessionAuthGuard)
  async historyMatch(@Param('matchId') matchId: string) {
    const match = await this.courtpiece.getHistory(matchId);
    if (!match) throw new NotFoundException({ error: 'Match not found' });
    return { match };
  }

  /** Host: change variant / match length / stake / timer / visibility between matches. */
  @Patch(':id/rules')
  @UseGuards(SessionAuthGuard)
  rules(@CurrentUser() user: User, @Param('id') id: string, @Body() body: unknown) {
    const room = this.courtpiece.get(id);
    if (!room) throw new NotFoundException({ error: 'Board not found' });
    const parsed = CourtpieceRulesPatchSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException({ error: parsed.error.message });
    const { turnSeconds, ...rest } = parsed.data;
    const result = room.configure(user.id, {
      ...rest,
      ...(turnSeconds !== undefined ? { turnTimeMs: turnSeconds * 1000 } : {}),
    });
    if (!result.ok) {
      if (user.id !== room.meta.hostUserId) throw new ForbiddenException({ error: result.error });
      throw new BadRequestException({ error: result.error });
    }
    return { ok: true };
  }

  /** Host: rematch with new partners. */
  @Post(':id/swap-partners')
  @UseGuards(SessionAuthGuard)
  swap(@CurrentUser() user: User, @Param('id') id: string) {
    const room = this.courtpiece.get(id);
    if (!room) throw new NotFoundException({ error: 'Board not found' });
    const result = room.swapPartners(user.id);
    if (!result.ok) throw new BadRequestException({ error: result.error });
    return { ok: true };
  }

  /** Add a bot at a difficulty (the WS courtpiece_add_bot has no difficulty yet). */
  @Post(':id/bots')
  @UseGuards(SessionAuthGuard)
  addBot(@CurrentUser() user: User, @Param('id') id: string, @Body() body: unknown) {
    const room = this.courtpiece.get(id);
    if (!room) throw new NotFoundException({ error: 'Board not found' });
    const parsed = CourtpieceAddBotBodySchema.safeParse(body ?? {});
    if (!parsed.success) throw new BadRequestException({ error: parsed.error.message });
    const seated = room.state.seats.some((s) => s.userId === user.id);
    if (user.id !== room.meta.hostUserId && !seated) {
      throw new ForbiddenException({ error: 'Sit at the table to add bots' });
    }
    const seating = this.site.getBotSeatingConfig();
    const result = room.addBot(
      user.id,
      parsed.data.seat,
      1,
      seating.names,
      seating,
      parsed.data.difficulty,
    );
    if (!result.ok) throw new BadRequestException({ error: result.error });
    return { ok: true, added: result.added ?? 0 };
  }

  @Get('invite/:code')
  byInvite(@Param('code') code: string) {
    const room = this.courtpiece.getByInvite(code);
    if (!room) throw new NotFoundException({ error: 'Board not found' });
    return {
      courtpieceId: room.meta.id,
      inviteCode: room.meta.inviteCode,
      name: room.meta.name,
      maxSeats: room.meta.maxSeats,
      rulesVariant: room.meta.rulesVariant,
    };
  }

  @Get(':id/chat')
  chatList(@Param('id') id: string, @Query('limit') limit?: string) {
    const room = this.courtpiece.get(id);
    if (!room) throw new NotFoundException({ error: 'Board not found' });
    const n = limit ? Number(limit) : 80;
    return { messages: room.listChat(Number.isFinite(n) ? n : 80) };
  }
}
