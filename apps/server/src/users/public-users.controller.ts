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
import {
  UsernameSchema,
  parseRecapYear,
  trophiesForFeaturedShelf,
  type PlayerRating,
} from '@poker/protocol';
import { RatingService } from '../ratings/rating.service.js';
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
import { PrivacyService } from '../account/privacy.service.js';
import { TrophyService } from '../trophies/trophy.service.js';

@Controller('api')
export class PublicUsersController {
  constructor(
    private readonly auth: AuthService,
    private readonly wallet: WalletService,
    private readonly friends: FriendsService,
    private readonly presence: PresenceService,
    private readonly history: HistoryService,
    private readonly rooms: RoomsService,
    private readonly privacy: PrivacyService,
    private readonly trophies: TrophyService,
    private readonly ratings: RatingService,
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

    const tokenEarly = bearerToken(
      req.header('authorization') ?? req.header('Authorization') ?? undefined,
    );
    const viewerEarly = tokenEarly ? await this.auth.resolveSession(tokenEarly) : null;
    const relEarly = viewerEarly
      ? await this.friends.getRelationship(viewerEarly.id, user.id)
      : { relationship: 'none' as const };
    const areFriendsEarly = relEarly.relationship === 'friends' || relEarly.relationship === 'self';
    if (!this.privacy.canSeeProfile(viewerEarly?.id ?? null, user, areFriendsEarly)) {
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
      city: string | null;
      bio: string | null;
      tableNickname: string | null;
      equippedBadgeId: string | null;
      friendCount: number;
      chipBalance: number;
      whuffieBalance: number;
      rating: PlayerRating;
      weeklyRank: number | null;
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
      city: user.city ?? null,
      bio: user.bio ?? null,
      tableNickname: user.tableNickname ?? null,
      equippedBadgeId: user.equippedBadgeId ?? null,
      friendCount,
      chipBalance: this.wallet.getBalance(user.id),
      whuffieBalance: this.wallet.getWhuffieBalance(user.id),
      rating: await this.ratings.ratingFor(user.id),
      weeklyRank: await this.weeklyRankFor(user.id),
      online: this.privacy.showsOnline(user) && this.presence.isOnline(user.id),
      playing: null,
    };

    const seat = this.rooms.locateSeated(user.id);
    if (seat && this.privacy.showsOnline(user)) {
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

  @Get('users/:username/trophies')
  async publicTrophies(@Param('username') rawUsername: string, @Req() req: Request) {
    const parsed = UsernameSchema.safeParse(rawUsername);
    if (!parsed.success) {
      throw new NotFoundException({ error: 'User not found' });
    }
    const user = this.auth.getUserByUsername(parsed.data);
    if (!user) {
      throw new NotFoundException({ error: 'User not found' });
    }
    const token = bearerToken(
      req.header('authorization') ?? req.header('Authorization') ?? undefined,
    );
    const viewer = token ? await this.auth.resolveSession(token) : null;
    const rel = viewer
      ? await this.friends.getRelationship(viewer.id, user.id)
      : { relationship: 'none' as const };
    const areFriends = rel.relationship === 'friends' || rel.relationship === 'self';
    if (!this.privacy.canSeeProfile(viewer?.id ?? null, user, areFriends)) {
      throw new NotFoundException({ error: 'User not found' });
    }
    const earned = await this.trophies.shelfFor(user.id, { includeLocked: false });
    return { trophies: trophiesForFeaturedShelf(earned, user.featuredTrophyIds ?? null) };
  }

  @Get('users/:username/friends')
  async publicFriends(@Param('username') rawUsername: string, @Req() req: Request) {
    const parsed = UsernameSchema.safeParse(rawUsername);
    if (!parsed.success) {
      throw new NotFoundException({ error: 'User not found' });
    }
    const user = this.auth.getUserByUsername(parsed.data);
    if (!user) {
      throw new NotFoundException({ error: 'User not found' });
    }
    const token = bearerToken(
      req.header('authorization') ?? req.header('Authorization') ?? undefined,
    );
    const viewer = token ? await this.auth.resolveSession(token) : null;
    if (viewer) this.presence.touch(viewer.id);
    const rel = viewer
      ? await this.friends.getRelationship(viewer.id, user.id)
      : { relationship: 'none' as const };
    const areFriends = rel.relationship === 'friends' || rel.relationship === 'self';
    if (!this.privacy.canSeeProfile(viewer?.id ?? null, user, areFriends)) {
      throw new NotFoundException({ error: 'User not found' });
    }

    const listed = await this.friends.listFriends(user.id);
    const friends = [];
    for (const friend of listed) {
      const subject = this.auth.getUser(friend.userId);
      if (!subject) continue;
      if (viewer && this.privacy.isBlockedEitherWay(viewer.id, subject.id)) continue;
      const friendRel = viewer
        ? await this.friends.getRelationship(viewer.id, subject.id)
        : { relationship: 'none' as const };
      const viewerKnowsFriend =
        friendRel.relationship === 'friends' || friendRel.relationship === 'self';
      if (!this.privacy.canSeeProfile(viewer?.id ?? null, subject, viewerKnowsFriend)) continue;

      const showOnline = this.privacy.showsOnline(subject);
      const seat = showOnline ? this.rooms.locateSeated(subject.id) : null;
      friends.push({
        userId: subject.id,
        username: subject.username,
        name: subject.name,
        avatarId: subject.avatarId,
        avatarUrl: subject.avatarUrl,
        online: showOnline ? this.presence.isOnline(subject.id) || Boolean(seat) : null,
        playing: !seat
          ? null
          : seat.isPrivate
            ? { tableId: null, name: null, isPrivate: true }
            : { tableId: seat.tableId, name: seat.name, isPrivate: false },
      });
    }
    return { friends };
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
    if (this.privacy.isBlockedEitherWay(viewer.id, other.id)) {
      throw new NotFoundException({ error: 'User not found' });
    }
    const rel = await this.friends.getRelationship(viewer.id, other.id);
    if (rel.relationship !== 'friends' || !this.privacy.sharesHands(other)) {
      return { hands: [] };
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

  @Get('users/:username/tables')
  async publicTables(
    @Param('username') rawUsername: string,
    @Req() req: Request,
    @Query() query: Record<string, unknown>,
  ) {
    const parsed = UsernameSchema.safeParse(rawUsername);
    if (!parsed.success) throw new NotFoundException({ error: 'User not found' });
    const user = this.auth.getUserByUsername(parsed.data);
    if (!user) throw new NotFoundException({ error: 'User not found' });

    const token = bearerToken(
      req.header('authorization') ?? req.header('Authorization') ?? undefined,
    );
    const viewer = token ? await this.auth.resolveSession(token) : null;
    if (viewer) this.presence.touch(viewer.id);
    const rel = viewer
      ? await this.friends.getRelationship(viewer.id, user.id)
      : { relationship: 'none' as const };
    const areFriends = rel.relationship === 'friends' || rel.relationship === 'self';
    if (!this.privacy.canSeeProfile(viewer?.id ?? null, user, areFriends)) {
      throw new NotFoundException({ error: 'User not found' });
    }

    const payload = await this.history.presentSharedTables({
      viewerId: user.id,
      otherId: null,
      query: parseTogetherQuery(query),
      headsUpTableIds: (ids, metas) => this.friends.headsUpTableIds(ids, metas),
    });
    if (viewer?.id === user.id) return payload;
    return {
      ...payload,
      tables: payload.tables.map((table) => ({
        ...table,
        hands: table.hands.map((hand) => ({
          ...hand,
          viewerCards: [],
          otherCards: null,
        })),
      })),
    };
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
    if (this.privacy.isBlockedEitherWay(viewer.id, other.id)) {
      throw new NotFoundException({ error: 'User not found' });
    }
    const tableRel = await this.friends.getRelationship(viewer.id, other.id);
    if (tableRel.relationship !== 'friends' || !this.privacy.sharesHands(other)) {
      return {
        truncated: false,
        summary: {
          tables: 0,
          sharedHands: 0,
          tablesWonViewer: 0,
          tablesWonOther: 0,
          handsWonViewer: 0,
          viewerNet: 0,
        },
        stats: {
          tables: 0,
          tablesLast90Days: 0,
          hands: 0,
          handsWon: 0,
          biggestPot: 0,
          biggestPotTableName: null,
          bestHandName: null,
          bestHandOwner: null,
        },
        matchCount: 0,
        matchHands: 0,
        tables: [],
        nextBefore: null,
        nextBeforeId: null,
      };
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

  private async weeklyRankFor(userId: string): Promise<number | null> {
    const since = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const nets = await this.wallet.chipNetSince(since);
    const scored = this.auth.listUsers().map((player) => ({
      userId: player.id,
      net: nets.get(player.id) ?? 0,
      hands: player.handsPlayed,
    }));
    scored.sort((a, b) => b.net - a.net || b.hands - a.hands);
    const index = scored.findIndex((row) => row.userId === userId);
    return index >= 0 ? index + 1 : null;
  }
}
