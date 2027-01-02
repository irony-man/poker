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
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  CreateContestBodySchema,
  InviteFriendsBodySchema,
  validateContestEntryFee,
  validateStakes,
  type ContestHandSummary,
  type ContestView,
} from '@poker/protocol';
import type { Request } from 'express';
import { AuthService } from '../auth/auth.service.js';
import type { User } from '../auth/auth.types.js';
import { bearerToken } from '../auth/bearer.js';
import { CurrentUser, SessionAuthGuard } from '../common/session-auth.guard.js';
import { FriendsService } from '../friends/friends.service.js';
import {
  HistoryService,
  summarizeHand,
  toOwnerHandRows,
  toPublicHandRows,
} from '../history/history.service.js';
import { ContestsService } from './contests.service.js';
import { publicErrorMessage } from '../common/public-error.js';

/** Hand numbers are counted from the oldest returned row, so keep this above any realistic contest length. */
const CONTEST_HANDS_LIMIT = 500;

@Controller('api/contests')
export class ContestsController {
  constructor(
    private readonly contests: ContestsService,
    private readonly auth: AuthService,
    private readonly friends: FriendsService,
    private readonly history: HistoryService,
  ) {}

  @Post()
  @UseGuards(SessionAuthGuard)
  async create(@CurrentUser() user: User, @Body() body: unknown) {
    const parsed = CreateContestBodySchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ error: parsed.error.message });
    }
    const d = parsed.data;
    const stakesError =
      validateStakes(d.smallBlind, d.bigBlind, d.startingStack) ??
      validateContestEntryFee(d.entryFee, d.startingStack);
    if (stakesError) {
      throw new BadRequestException({ error: stakesError });
    }
    try {
      let contest = await this.contests.create({
        name: d.name,
        mode: d.mode,
        hostUserId: user.id,
        hostName: user.name,
        fieldSize: d.fieldSize,
        startingStack: d.startingStack,
        smallBlind: d.smallBlind,
        bigBlind: d.bigBlind,
        turnTimeMs: d.turnTimeMs,
        entryFee: d.entryFee,
        botCount: d.botCount,
        isPrivate: d.isPrivate,
        inviteCode: d.inviteCode,
        autoStart: d.autoStart,
        handLimit: d.handLimit,
        startsAt: d.startsAt ?? null,
      });

      let inviteCount = 0;
      if (d.inviteFriendIds.length > 0) {
        const invites = await this.friends.createFriendInvites(user.id, d.inviteFriendIds, {
          kind: 'contest',
          contestId: contest.id,
          inviteCode: contest.inviteCode,
        });
        inviteCount = invites.length;
        if (invites.length > 0) {
          const pending = invites.map((ch) => {
            const friend = this.auth.getUser(ch.challengedId);
            return {
              userId: ch.challengedId,
              name: friend?.name ?? 'Friend',
            };
          });
          const updated = this.contests.recordPendingInvites(contest.id, pending);
          if (updated) contest = updated;
        }
      }

      return { contest, inviteCount, ...this.paidBalance(contest, user.id) };
    } catch (err) {
      const message = publicErrorMessage(err, 'Failed to create contest');
      if (message.includes('already in use')) {
        throw new ConflictException({ error: message });
      }
      throw new BadRequestException({ error: message });
    }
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
    const contest = this.contests.get(id);
    if (!contest) throw new NotFoundException({ error: 'Contest not found' });
    if (contest.hostUserId !== user.id) {
      throw new ForbiddenException({ error: 'Only the host can invite friends' });
    }
    if (contest.status !== 'registering') {
      throw new BadRequestException({ error: 'Registration is closed' });
    }
    if (parsed.data.friendUserIds.length === 0) {
      return { inviteCount: 0, challengeIds: [] as string[], contest };
    }
    const challenges = await this.friends.createFriendInvites(user.id, parsed.data.friendUserIds, {
      kind: 'contest',
      contestId: contest.id,
      inviteCode: contest.inviteCode,
    });
    let updatedContest = contest;
    if (challenges.length > 0) {
      const pending = challenges.map((ch) => {
        const friend = this.auth.getUser(ch.challengedId);
        return {
          userId: ch.challengedId,
          name: friend?.name ?? 'Friend',
        };
      });
      updatedContest = this.contests.recordPendingInvites(contest.id, pending) ?? contest;
    }
    return {
      inviteCount: challenges.length,
      challengeIds: challenges.map((c) => c.id),
      contest: updatedContest,
    };
  }

  @Get('last-week')
  lastWeek() {
    const since = Date.now() - 7 * 24 * 60 * 60 * 1000;
    return { contests: this.contests.listCompletedSince(since) };
  }

  @Get()
  listPublic() {
    return { contests: this.contests.listPublic() };
  }

  @Get('browse')
  listBrowse() {
    return { contests: this.contests.listPublicBrowse() };
  }

  @Get('mine')
  @UseGuards(SessionAuthGuard)
  listMine(@CurrentUser() user: User) {
    return { contests: this.contests.listForUser(user.id) };
  }

  @Get('social')
  @UseGuards(SessionAuthGuard)
  async listSocial(@CurrentUser() user: User) {
    const all = this.contests.listAll().filter((c) => c.status !== 'cancelled');
    const invited = all.filter(
      (c) =>
        (c.pendingInvites ?? []).some((p) => p.userId === user.id) &&
        !c.entrants.some((e) => e.userId === user.id),
    );
    const invitedIds = new Set(invited.map((c) => c.id));
    const friendList = await this.friends.listFriends(user.id);
    const friendIds = new Set(friendList.map((f) => f.userId));
    const friends =
      friendIds.size === 0
        ? []
        : all.filter(
            (c) =>
              !invitedIds.has(c.id) &&
              (friendIds.has(c.hostUserId) || c.entrants.some((e) => friendIds.has(e.userId))),
          );
    return { invited, friends };
  }

  @Get('invite/:code')
  byInvite(@Param('code') code: string) {
    const contest = this.contests.getByInvite(code);
    if (!contest) throw new NotFoundException({ error: 'Contest not found' });
    return { contest };
  }

  @Get(':id/history')
  async historyList(@Param('id') id: string, @Req() req: Request) {
    const raw = await this.history.listHandsForContest(id, CONTEST_HANDS_LIMIT);
    const token = bearerToken(
      req.header('authorization') ?? req.header('Authorization') ?? undefined,
    );
    const viewer = token ? await this.auth.resolveSession(token) : null;
    const hands = viewer ? toOwnerHandRows(raw, viewer.id) : toPublicHandRows(raw);
    return { hands };
  }

  @Get(':id/hands')
  async handList(
    @Param('id') id: string,
    @Req() req: Request,
  ): Promise<{ hands: ContestHandSummary[] }> {
    const raw = await this.history.listHandsForContest(id, CONTEST_HANDS_LIMIT);
    const token = bearerToken(
      req.header('authorization') ?? req.header('Authorization') ?? undefined,
    );
    const viewer = token ? await this.auth.resolveSession(token) : null;
    const rows = viewer ? toOwnerHandRows(raw, viewer.id) : toPublicHandRows(raw);
    const total = rows.length;
    const hands = rows.map((row, i) => {
      const s = summarizeHand(row);
      return {
        id: s.id,
        handNumber: total - i,
        startedAt: s.startedAt ? new Date(s.startedAt).getTime() : null,
        endedAt: s.endedAt ? new Date(s.endedAt).getTime() : null,
        winners: s.winners.map((w) => ({
          name: w.name ?? `Seat ${w.seat + 1}`,
          amount: w.amount,
          handName: w.handName ?? null,
        })),
        resultJson: row.resultJson,
      };
    });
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
      contestId: id,
      limit: Number.isFinite(n) ? n : 80,
      before: b && Number.isFinite(b) ? b : undefined,
    });
    return { messages };
  }

  @Get(':id')
  getOne(@Param('id') id: string) {
    const contest = this.contests.get(id);
    if (!contest) throw new NotFoundException({ error: 'Contest not found' });
    return { contest };
  }

  @Post(':id/register')
  @UseGuards(SessionAuthGuard)
  async register(@CurrentUser() user: User, @Param('id') id: string) {
    const result = await this.contests.register(id, user.id, user.name);
    if (!result.ok) throw new BadRequestException({ error: result.error });
    return { contest: result.contest, ...this.paidBalance(result.contest, user.id) };
  }

  @Post(':id/unregister')
  @UseGuards(SessionAuthGuard)
  async unregister(@CurrentUser() user: User, @Param('id') id: string) {
    const result = await this.contests.unregister(id, user.id);
    if (!result.ok) throw new BadRequestException({ error: result.error });
    return { contest: result.contest, ...this.paidBalance(result.contest, user.id) };
  }

  /** Wallet chips after a paid entry or refund, so the client can update its balance. */
  private paidBalance(contest: ContestView | undefined, userId: string): { chipBalance?: number } {
    if (!contest || contest.entryFee <= 0) return {};
    return { chipBalance: this.contests.chipBalance(userId) };
  }

  @Post(':id/start')
  @UseGuards(SessionAuthGuard)
  async start(@CurrentUser() user: User, @Param('id') id: string) {
    const result = await this.contests.start(id, user.id);
    if (!result.ok) throw new BadRequestException({ error: result.error });
    return { contest: result.contest };
  }

  @Post(':id/cancel')
  @UseGuards(SessionAuthGuard)
  async cancel(@CurrentUser() user: User, @Param('id') id: string) {
    const result = await this.contests.cancelByHost(id, user.id);
    if (!result.ok) throw new BadRequestException({ error: result.error });
    return { contest: result.contest };
  }
}
