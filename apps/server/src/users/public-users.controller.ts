import {
  BadRequestException,
  Controller,
  Get,
  NotFoundException,
  Param,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { UsernameSchema, parseRecapYear } from '@poker/protocol';
import type { Request } from 'express';
import { AuthService } from '../auth/auth.service.js';
import type { User } from '../auth/auth.types.js';
import { bearerToken } from '../auth/bearer.js';
import { CurrentUser, SessionAuthGuard } from '../common/session-auth.guard.js';
import { FriendsService } from '../friends/friends.service.js';
import { HistoryService, toOwnerHandRows } from '../history/history.service.js';
import { parseTogetherQuery } from '../history/tables-together.js';
import { PresenceService } from '../presence/presence.service.js';
import { RoomsService } from '../rooms/rooms.service.js';
import { WalletService } from '../wallet/wallet.service.js';

@Controller('api')
export class PublicUsersController {
  constructor(
    private readonly auth: AuthService,
    private readonly wallet: WalletService,
    private readonly friends: FriendsService,
    private readonly presence: PresenceService,
    private readonly history: HistoryService,
    private readonly rooms: RoomsService,
  ) {}

  @Get('users/:username')
  async publicProfile(
    @Param('username') rawUsername: string,
    @Req() req: Request,
  ) {
    const parsed = UsernameSchema.safeParse(rawUsername);
    if (!parsed.success) {
      throw new NotFoundException({ error: 'User not found' });
    }

    const user = this.auth.getUserByUsername(parsed.data);
    if (!user) {
      throw new NotFoundException({ error: 'User not found' });
    }

    await this.wallet.ensureStartingBalance(user.id);
    await this.wallet.ensureStartingWhuffies(user.id);
    const friendCount = await this.friends.countFriends(user.id);

    const body: {
      id: string;
      username: string;
      name: string;
      avatarId: number;
      avatarUrl: string | null;
      createdAt: number;
      handsPlayed: number;
      equippedBadgeId: string | null;
      friendCount: number;
      chipBalance: number;
      whuffieBalance: number;
      relationship?: 'self' | 'friends' | 'outgoing' | 'incoming' | 'none';
      incomingRequestId?: string;
      outgoingRequestId?: string;
      online: boolean;
      playing: {
        tableId: string;
        name: string;
        isPrivate: boolean;
      } | null;
      outgoingChallengeId?: string;
      outgoingChallengeTableId?: string;
    } = {
      id: user.id,
      username: user.username,
      name: user.name,
      avatarId: user.avatarId,
      avatarUrl: user.avatarUrl,
      createdAt: user.createdAt,
      handsPlayed: user.handsPlayed ?? 0,
      equippedBadgeId: user.equippedBadgeId ?? null,
      friendCount,
      chipBalance: this.wallet.getBalance(user.id),
      whuffieBalance: this.wallet.getWhuffieBalance(user.id),
      online: this.presence.isOnline(user.id),
      playing: null,
    };

    const seat = this.rooms.locateSeated(user.id);
    if (seat) {
      body.playing = {
        tableId: seat.tableId,
        name: seat.name,
        isPrivate: seat.isPrivate,
      };
      body.online = true;
    }

    const token = bearerToken(
      req.header('authorization') ?? req.header('Authorization') ?? undefined,
    );
    if (token) {
      const viewer = await this.auth.resolveSession(token);
      if (viewer) {
        this.presence.touch(viewer.id);
        const rel = await this.friends.getRelationship(viewer.id, user.id);
        body.relationship = rel.relationship;
        if (rel.incomingRequestId) body.incomingRequestId = rel.incomingRequestId;
        if (rel.outgoingRequestId) body.outgoingRequestId = rel.outgoingRequestId;
        const pending = await this.friends.pendingHeadsUpChallenge(viewer.id, user.id);
        if (pending) {
          body.outgoingChallengeId = pending.id;
          body.outgoingChallengeTableId = pending.tableId;
        }
      }
    }

    return body;
  }

  @Get('users/:username/hands-together')
  @UseGuards(SessionAuthGuard)
  async handsTogether(
    @Param('username') rawUsername: string,
    @CurrentUser() viewer: User,
    @Query('limit') limit?: string,
  ) {
    const parsed = UsernameSchema.safeParse(rawUsername);
    if (!parsed.success) {
      throw new NotFoundException({ error: 'User not found' });
    }

    const other = this.auth.getUserByUsername(parsed.data);
    if (!other) {
      throw new NotFoundException({ error: 'User not found' });
    }
    if (other.id === viewer.id) {
      throw new BadRequestException({ error: 'Use /api/me/hands for your own history' });
    }

    const n = limit ? Number(limit) : 50;
    const hands = toOwnerHandRows(
      await this.history.listHandsForUsers(
        viewer.id,
        other.id,
        Number.isFinite(n) ? n : 50,
      ),
      viewer.id,
    );
    return { hands };
  }

  @Get('users/:username/tables-together')
  @UseGuards(SessionAuthGuard)
  async tablesTogether(
    @Param('username') rawUsername: string,
    @CurrentUser() viewer: User,
    @Query() query: Record<string, unknown>,
  ) {
    const parsed = UsernameSchema.safeParse(rawUsername);
    if (!parsed.success) throw new NotFoundException({ error: 'User not found' });
    const other = this.auth.getUserByUsername(parsed.data);
    if (!other) throw new NotFoundException({ error: 'User not found' });
    if (other.id === viewer.id) {
      throw new BadRequestException({ error: 'Use /api/me/tables for your own tables' });
    }
    return this.history.presentSharedTables({
      viewerId: viewer.id,
      otherId: other.id,
      query: parseTogetherQuery(query),
      headsUpTableIds: (ids, metas) => this.friends.headsUpTableIds(ids, metas),
    });
  }

  @Get('users/:username/recap/:year')
  async publicRecap(
    @Param('username') rawUsername: string,
    @Param('year') rawYear: string,
  ) {
    const parsed = UsernameSchema.safeParse(rawUsername);
    if (!parsed.success) throw new NotFoundException({ error: 'User not found' });
    const year = parseRecapYear(rawYear);
    if (year == null) throw new BadRequestException({ error: 'Invalid year' });
    const user = this.auth.getUserByUsername(parsed.data);
    if (!user) throw new NotFoundException({ error: 'User not found' });
    const saved = await this.history.loadPublicRecapYear(user.id, year, {
      username: user.username,
      name: user.name,
      avatarId: user.avatarId,
      avatarUrl: user.avatarUrl,
    });
    if (!saved) throw new NotFoundException({ error: 'Recap not found' });
    return saved;
  }

  /** Saved roast only — never triggers an LLM call or hand scan. */
  @Get('users/:username/recap/:year/banter')
  async publicRecapBanter(
    @Param('username') rawUsername: string,
    @Param('year') rawYear: string,
  ) {
    const parsed = UsernameSchema.safeParse(rawUsername);
    if (!parsed.success) throw new NotFoundException({ error: 'User not found' });
    const year = parseRecapYear(rawYear);
    if (year == null) throw new BadRequestException({ error: 'Invalid year' });
    const user = this.auth.getUserByUsername(parsed.data);
    if (!user) throw new NotFoundException({ error: 'User not found' });
    const cached = await this.history.getCachedRecapBanter(user.id, year);
    if (!cached) return { text: null as string | null, source: null, cached: false };
    return cached;
  }
}
