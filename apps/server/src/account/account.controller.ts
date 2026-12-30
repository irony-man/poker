import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  NotFoundException,
  Param,
  Patch,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import {
  BlockUserBodySchema,
  DAILY_BONUS_CHIPS,
  DeleteAccountBodySchema,
  UpdatePrivacyBodySchema,
  istDayKey,
  nextIstMidnight,
} from '@poker/protocol';
import * as argon2 from 'argon2';
import type { Request, Response } from 'express';
import { AuthService } from '../auth/auth.service.js';
import { bearerToken } from '../auth/bearer.js';
import type { User } from '../auth/auth.types.js';
import { CurrentUser, SessionAuthGuard } from '../common/session-auth.guard.js';
import { ContestsService } from '../contests/contests.service.js';
import { FriendsService } from '../friends/friends.service.js';
import { HistoryService } from '../history/history.service.js';
import { LudoRoomsService } from '../ludo/ludo.service.js';
import { PresenceService } from '../presence/presence.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { RoomsService } from '../rooms/rooms.service.js';
import { SiteConfigService } from '../site-config/site-config.service.js';
import { WalletService } from '../wallet/wallet.service.js';
import { TrophyService } from '../trophies/trophy.service.js';
import { RatingService } from '../ratings/rating.service.js';
import { PrivacyService } from './privacy.service.js';
import { zipStore } from './zip-store.js';

@Controller('api')
@UseGuards(SessionAuthGuard)
export class AccountController {
  constructor(
    private readonly auth: AuthService,
    private readonly wallet: WalletService,
    private readonly privacy: PrivacyService,
    private readonly friends: FriendsService,
    private readonly history: HistoryService,
    private readonly rooms: RoomsService,
    private readonly contests: ContestsService,
    private readonly ludo: LudoRoomsService,
    private readonly presence: PresenceService,
    private readonly realtime: RealtimeService,
    private readonly site: SiteConfigService,
    private readonly trophyShelf: TrophyService,
    private readonly ratings: RatingService,
  ) {}

  @Get('me/privacy')
  privacySettings(@CurrentUser() user: User) {
    const fresh = this.auth.getUser(user.id) ?? user;
    return this.privacy.privacyOf(fresh);
  }

  @Patch('me/privacy')
  async patchPrivacy(@CurrentUser() user: User, @Body() body: unknown) {
    const parsed = UpdatePrivacyBodySchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException({ error: parsed.error.message });
    return this.privacy.updatePrivacy(user.id, parsed.data);
  }

  @Get('me/blocks')
  blocks(@CurrentUser() user: User) {
    return { players: this.privacy.listBlocks(user.id) };
  }

  @Post('me/blocks')
  async block(@CurrentUser() user: User, @Body() body: unknown) {
    const parsed = BlockUserBodySchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException({ error: parsed.error.message });
    try {
      return await this.privacy.block(user.id, parsed.data.userId, parsed.data.reason);
    } catch (err) {
      throw new BadRequestException({ error: err instanceof Error ? err.message : 'Could not block' });
    }
  }

  @Delete('me/blocks/:userId')
  async unblock(@CurrentUser() user: User, @Param('userId') userId: string) {
    await this.privacy.unblock(user.id, userId);
    return { ok: true as const };
  }

  @Get('me/sessions')
  async sessions(@CurrentUser() user: User, @Req() req: Request) {
    const token = bearerToken(req.header('authorization') ?? req.header('Authorization') ?? undefined);
    const sessions = await this.auth.listSessions(user.id);
    return {
      sessions: sessions.map((session) => ({
        id: session.token.slice(0, 12),
        current: session.token === token,
        userAgent: session.userAgent ?? null,
        ip: session.ip ?? null,
        createdAt: session.createdAt ?? session.expiresAt,
        lastSeenAt: session.lastSeenAt ?? session.createdAt ?? Date.now(),
      })),
    };
  }

  @Get('me/daily-bonus')
  dailyBonus(@CurrentUser() user: User) {
    const fresh = this.auth.getUser(user.id) ?? user;
    const today = istDayKey();
    const ready = fresh.dailyBonusOn !== today;
    return {
      amount: DAILY_BONUS_CHIPS,
      ready,
      claimedOn: fresh.dailyBonusOn ?? null,
      nextClaimAt: ready ? null : nextIstMidnight(),
    };
  }

  @Post('me/daily-bonus')
  @HttpCode(200)
  async claimDailyBonus(@CurrentUser() user: User) {
    const fresh = this.auth.getUser(user.id);
    if (!fresh) throw new UnauthorizedException({ error: 'Unknown user' });
    const today = istDayKey();
    if (fresh.dailyBonusOn === today) {
      throw new BadRequestException({ error: 'Daily bonus already claimed today' });
    }
    const result = await this.wallet.credit(user.id, DAILY_BONUS_CHIPS, 'daily_bonus');
    await this.auth.setDailyBonusOn(user.id, today);
    return { amount: DAILY_BONUS_CHIPS, balance: result.balance, claimedOn: today };
  }

  @Post('me/reset-chips')
  @HttpCode(200)
  async resetChips(@CurrentUser() user: User) {
    const target = this.site.getEconomy().startingChipGrant;
    const current = this.wallet.getBalance(user.id);
    const delta = target - current;
    if (delta > 0) await this.wallet.credit(user.id, delta, 'player_reset');
    else if (delta < 0) await this.wallet.debit(user.id, -delta, 'player_reset');
    return { balance: this.wallet.getBalance(user.id), resetTo: target };
  }

  @Get('me/weekly-rank')
  async weeklyRank(@CurrentUser() user: User) {
    return this.rankFor(user.id);
  }

  @Get('me/trophies')
  async trophies(@CurrentUser() user: User) {
    return { trophies: await this.trophyShelf.shelfFor(user.id, { includeLocked: true }) };
  }

  @Get('me/export')
  @Header('Content-Type', 'application/zip')
  async exportData(@CurrentUser() user: User, @Res() res: Response) {
    const fresh = this.auth.getUser(user.id) ?? user;
    const trail = {
      chips: await this.wallet.listTrail(user.id, 'chips', { limit: 100 }),
      whuffies: await this.wallet.listTrail(user.id, 'whuffies', { limit: 100 }),
    };
    const hands = await this.history.listHandsForUser(user.id, 200);
    const zip = zipStore([
      {
        name: 'profile.json',
        data: JSON.stringify(
          {
            id: fresh.id,
            username: fresh.username,
            name: fresh.name,
            city: fresh.city ?? null,
            bio: fresh.bio ?? null,
            createdAt: fresh.createdAt,
            chipBalance: this.wallet.getBalance(user.id),
            whuffieBalance: this.wallet.getWhuffieBalance(user.id),
            rating: await this.ratings.ratingFor(user.id),
            handsPlayed: fresh.handsPlayed,
          },
          null,
          2,
        ),
      },
      { name: 'wallet.json', data: JSON.stringify(trail ?? { note: 'See /api/me/wallet/trail' }, null, 2) },
      {
        name: 'hands.json',
        data: JSON.stringify(
          hands.map((hand) => ({ id: hand.id, tableId: hand.tableId, startedAt: hand.startedAt })),
          null,
          2,
        ),
      },
    ]);
    res.setHeader('Content-Disposition', 'attachment; filename="pokr-account.zip"');
    res.send(zip);
  }

  @Delete('me')
  async deleteMe(@CurrentUser() user: User, @Body() body: unknown) {
    const parsed = DeleteAccountBodySchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException({ error: 'Type DELETE to confirm' });
    const fresh = this.auth.getUser(user.id);
    if (!fresh) throw new NotFoundException({ error: 'User not found' });
    if (fresh.passwordHash) {
      if (!parsed.data.password) throw new BadRequestException({ error: 'Password required' });
      const ok = await argon2.verify(fresh.passwordHash, parsed.data.password);
      if (!ok) throw new BadRequestException({ error: 'Password is incorrect' });
    }
    this.realtime.sendToUser(user.id, {
      type: 'error',
      message: 'This account was deleted',
      code: 'account_deleted',
    });
    this.rooms.leaveUser(user.id);
    this.ludo.leaveUser(user.id);
    await this.contests.removeUser(user.id);
    await this.friends.purgeUser(user.id);
    await this.trophyShelf.purgeUser(user.id);
    await this.ratings.purgeUser(user.id);
    this.privacy.purgeUser(user.id);
    this.presence.clear(user.id);
    const deleted = await this.auth.deleteUser(user.id);
    if (!deleted) throw new NotFoundException({ error: 'User not found' });
    return { ok: true as const };
  }

  private async rankFor(userId: string) {
    const since = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const nets = await this.wallet.chipNetSince(since);
    const players = this.auth.listUsers();
    const scored = players.map((player) => ({
      userId: player.id,
      net: nets.get(player.id) ?? 0,
      hands: player.handsPlayed,
    }));
    scored.sort((a, b) => b.net - a.net || b.hands - a.hands);
    const index = scored.findIndex((row) => row.userId === userId);
    return { rank: index >= 0 ? index + 1 : null, players: scored.length };
  }
}