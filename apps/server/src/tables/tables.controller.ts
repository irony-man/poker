import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CreateTableBodySchema, InviteFriendsBodySchema, validateStakes } from '@poker/protocol';
import type { User } from '../auth/auth.types.js';
import { CurrentUser, SessionAuthGuard } from '../common/session-auth.guard.js';
import { FriendsService } from '../friends/friends.service.js';
import { HistoryService, toPublicHandRows } from '../history/history.service.js';
import { parseTogetherQuery } from '../history/tables-together.js';
import { MAX_TABLE_SEATS } from '../rooms/room.js';
import { AuthService } from '../auth/auth.service.js';
import { RoomsService } from '../rooms/rooms.service.js';
import { publicErrorMessage } from '../common/public-error.js';

@Controller('api/tables')
export class TablesController {
  constructor(
    private readonly rooms: RoomsService,
    private readonly friends: FriendsService,
    private readonly history: HistoryService,
    private readonly auth: AuthService,
  ) {}

  @Post()
  @UseGuards(SessionAuthGuard)
  async create(@CurrentUser() user: User, @Body() body: unknown) {
    const parsed = CreateTableBodySchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ error: parsed.error.message });
    }
    const d = parsed.data;
    const stakesError = validateStakes(d.smallBlind, d.bigBlind, d.buyIn);
    if (stakesError) {
      throw new BadRequestException({ error: stakesError });
    }
    const maxBots = Math.max(0, d.maxSeats - 1);
    const bots = Math.min(d.botCount, maxBots);
    let meta;
    try {
      meta = this.rooms.create({
        name: d.name,
        hostUserId: user.id,
        isPrivate: d.isPrivate,
        inviteCode: d.inviteCode,
        lobby: d.lobby && d.isPrivate,
        config: {
          maxSeats: d.maxSeats,
          smallBlind: d.smallBlind,
          bigBlind: d.bigBlind,
          buyIn: d.buyIn,
          turnTimeMs: d.turnTimeMs,
        },
      });
    } catch (err) {
      const message = publicErrorMessage(err, 'Failed to create table');
      if (message.includes('already in use')) {
        throw new ConflictException({ error: message });
      }
      throw new BadRequestException({ error: message });
    }
    const room = this.rooms.get(meta.id)!;
    if (bots > 0) {
      room.addBot(user.id, undefined, d.buyIn, bots);
    }

    let inviteCount = 0;
    if (d.inviteFriendIds.length > 0) {
      const invites = await this.friends.createFriendInvites(user.id, d.inviteFriendIds, {
        kind: 'table',
        tableId: meta.id,
        inviteCode: meta.inviteCode,
      });
      inviteCount = invites.length;
    }

    return {
      tableId: meta.id,
      inviteCode: meta.inviteCode,
      name: meta.name,
      config: meta.config,
      botsAdded: bots,
      inviteCount,
    };
  }

  @Get()
  listPublic() {
    return { tables: this.withAvatars(this.rooms.listPublicLobby()) };
  }

  @Get('lobby-stats')
  lobbyStats() {
    const tables = this.rooms.listPublicLobby();
    const playingNow = tables.reduce((sum, table) => sum + table.seatedCount, 0);
    const openTables = tables.filter((table) => table.seatedCount < table.maxSeats).length;
    return { playingNow, openTables, foreverFree: true };
  }

  private withAvatars(
    tables: ReturnType<RoomsService['listPublicLobby']>,
  ) {
    return tables.map((table) => ({
      ...table,
      players: table.players.map((player) => {
        const user = this.auth.getUser(player.userId);
        return {
          ...player,
          name: user?.tableNickname || user?.name || player.name,
          avatarId: user?.avatarId ?? 0,
          avatarUrl: user?.avatarUrl ?? null,
        };
      }),
    }));
  }

  @Get('recent')
  @UseGuards(SessionAuthGuard)
  async listRecent(@CurrentUser() user: User) {
    const shared = await this.history.presentSharedTables({
      viewerId: user.id,
      otherId: null,
      query: parseTogetherQuery({ limit: '6' }),
      headsUpTableIds: (ids, metas) => this.friends.headsUpTableIds(ids, metas),
    });
    const sharedById = new Map(shared.tables.map((t) => [t.tableId, t]));
    const seen = new Set<string>();
    const tables: Array<{
      tableId: string;
      name: string;
      inviteCode: string | null;
      isLive: boolean;
      smallBlind: number | null;
      bigBlind: number | null;
      seatedCount: number;
      maxSeats: number;
      handsPlayed: number;
      lastPlayedAt: number;
      seated: boolean;
    }> = [];

    for (const room of this.rooms.listSeatedFor(user.id)) {
      const history = sharedById.get(room.meta.id);
      seen.add(room.meta.id);
      tables.push({
        tableId: room.meta.id,
        name: room.meta.name,
        inviteCode: room.meta.inviteCode,
        isLive: true,
        smallBlind: room.meta.config.smallBlind,
        bigBlind: room.meta.config.bigBlind,
        seatedCount: room.seatedCount(),
        maxSeats: room.meta.config.maxSeats,
        handsPlayed: history?.sharedHands ?? 0,
        lastPlayedAt: history?.endedAt ?? Date.now(),
        seated: true,
      });
    }

    for (const t of shared.tables) {
      if (seen.has(t.tableId)) continue;
      const liveRoom = this.rooms.get(t.tableId);
      tables.push({
        tableId: t.tableId,
        name: liveRoom?.meta.name ?? t.name ?? 'Poker table',
        inviteCode: liveRoom?.meta.inviteCode ?? null,
        isLive: !!liveRoom,
        smallBlind: liveRoom?.meta.config.smallBlind ?? t.smallBlind ?? null,
        bigBlind: liveRoom?.meta.config.bigBlind ?? t.bigBlind ?? null,
        seatedCount: liveRoom ? liveRoom.seatedCount() : 0,
        maxSeats: liveRoom?.meta.config.maxSeats ?? 6,
        handsPlayed: t.sharedHands,
        lastPlayedAt: t.endedAt,
        seated: liveRoom ? liveRoom.isSeated(user.id) : false,
      });
    }

    return { tables: tables.slice(0, 8) };
  }

  @Get('invite/:code')
  byInvite(@Param('code') code: string) {
    const room = this.rooms.getByInvite(code);
    if (!room) throw new NotFoundException({ error: 'Table not found' });
    return {
      tableId: room.meta.id,
      inviteCode: room.meta.inviteCode,
      name: room.meta.name,
      config: room.meta.config,
    };
  }

  @Get(':id/history')
  async historyList(@Param('id') id: string) {
    const hands = toPublicHandRows(await this.history.listHands(id, 50));
    return { hands };
  }

  @Get(':id/chat')
  async chatList(
    @Param('id') id: string,
    @Query('limit') limit?: string,
    @Query('before') before?: string,
  ) {
    const n = limit ? Number(limit) : 80;
    const b = before ? Number(before) : undefined;
    const messages = await this.history.listChat({
      tableId: id,
      limit: Number.isFinite(n) ? n : 80,
      before: b && Number.isFinite(b) ? b : undefined,
    });
    return { messages };
  }

  @Post(':id/invite-friends')
  @UseGuards(SessionAuthGuard)
  async inviteFriends(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const parsed = InviteFriendsBodySchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({ error: parsed.error.message });
    }
    const room = this.rooms.get(id);
    if (!room) throw new NotFoundException({ error: 'Table not found' });
    if (room.meta.hostUserId !== user.id) {
      throw new ForbiddenException({ error: 'Only the host can invite friends' });
    }
    if (!room.meta.isPrivate || room.isTournament()) {
      throw new BadRequestException({ error: 'Invites are only for private tables' });
    }
    const openSlots = MAX_TABLE_SEATS - room.seatedCount();
    if (openSlots <= 0) {
      throw new BadRequestException({ error: `Table is full (${MAX_TABLE_SEATS} players)` });
    }
    const friendUserIds = parsed.data.friendUserIds
      .filter((id) => !room.isSeated(id))
      .slice(0, openSlots);
    if (friendUserIds.length === 0) {
      return { inviteCount: 0, challengeIds: [] as string[], seatsAdded: 0 };
    }
    const challenges = await this.friends.createFriendInvites(user.id, friendUserIds, {
      kind: 'table',
      tableId: room.meta.id,
      inviteCode: room.meta.inviteCode,
    });
    const growth = room.growSeatsForInvites(challenges.map((c) => c.challengedId));
    const seatByUser = room.assignInviteSeats(challenges.map((c) => c.challengedId));
    const seatsById: Record<string, number> = {};
    for (const c of challenges) {
      const seat = seatByUser[c.challengedId];
      if (typeof seat === 'number') seatsById[c.id] = seat;
    }
    if (Object.keys(seatsById).length > 0) {
      await this.friends.setChallengeSeats(seatsById);
    }
    return {
      inviteCount: challenges.length,
      challengeIds: challenges.map((c) => c.id),
      seatsAdded: growth.added,
      seats: seatsById,
    };
  }
}
