import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ChallengeFriendBodySchema,
  CreateFriendGroupBodySchema,
  FriendEmailInviteBodySchema,
  FriendRequestBodySchema,
  FriendRespondBodySchema,
  InviteCrewMemberBodySchema,
  DEFAULT_STAKE_ID,
  InviteFriendGroupBodySchema,
  stakeById,
  UpdateFriendGroupBodySchema,
  validateStakes,
} from '@poker/protocol';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from '../auth/auth.service.js';
import type { User } from '../auth/auth.types.js';
import { CurrentUser, SessionAuthGuard } from '../common/session-auth.guard.js';
import { RoomsService } from '../rooms/rooms.service.js';
import { FriendsService } from './friends.service.js';
import { publicErrorMessage } from '../common/public-error.js';

const defaultStake = stakeById(DEFAULT_STAKE_ID)!;

@Controller('api/friends')
@UseGuards(SessionAuthGuard)
export class FriendsController {
  constructor(
    private readonly friends: FriendsService,
    private readonly auth: AuthService,
    private readonly rooms: RoomsService,
  ) {}

  @Get()
  async list(@CurrentUser() user: User) {
    try {
      const [
        friendList,
        incoming,
        outgoing,
        pendingChallenges,
        outgoingChallenges,
        groups,
        incomingCrewInvites,
        activeCrewTables,
      ] = await Promise.all([
          this.friends.listFriends(user.id),
          this.friends.listIncomingRequests(user.id),
          this.friends.listOutgoingRequests(user.id),
          this.friends.listPendingChallenges(user.id),
          this.friends.listOutgoingChallenges(user.id),
          this.friends.listGroups(user.id),
          this.friends.listIncomingCrewInvites(user.id),
          this.friends.listActiveCrewTables(user.id),
        ]);
      return {
        friends: friendList,
        incoming,
        outgoing,
        pendingChallenges,
        outgoingChallenges,
        groups,
        incomingCrewInvites,
        activeCrewTables,
      };
    } catch (err) {
      throw new BadRequestException({
        error: publicErrorMessage(err, 'Failed'),
      });
    }
  }

  @Get('crew-tables')
  async crewTables(@CurrentUser() user: User) {
    try {
      return { tables: await this.friends.listActiveCrewTables(user.id) };
    } catch (err) {
      throw new BadRequestException({
        error: publicErrorMessage(err, 'Failed'),
      });
    }
  }

  @Get('search')
  search(@CurrentUser() user: User, @Query('q') q?: string) {
    const users = this.friends.searchUsers(String(q ?? ''), user.id).map((u) => ({
      userId: u.id,
      name: u.username || u.name,
      username: u.username,
      avatarId: u.avatarId,
      avatarUrl: u.avatarUrl,
    }));
    return { users };
  }

  @Get('suggestions')
  async suggestions(@CurrentUser() user: User) {
    try {
      const suggestions = await this.friends.listSuggestions(user.id);
      return { suggestions };
    } catch (err) {
      throw new BadRequestException({
        error: publicErrorMessage(err, 'Failed'),
      });
    }
  }

  @Post('suggestions/:userId/dismiss')
  async dismissSuggestion(@CurrentUser() user: User, @Param('userId') userId: string) {
    if (!this.auth.getUser(userId)) {
      throw new NotFoundException({ error: 'Player not found' });
    }
    await this.friends.dismissSuggestion(user.id, userId);
    return { ok: true };
  }

  @Get('link')
  friendLink(@CurrentUser() user: User) {
    return this.friends.friendLink(user.id);
  }

  @Post('invite-email')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async inviteEmail(@CurrentUser() user: User, @Body() body: unknown) {
    const parsed = FriendEmailInviteBodySchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ error: 'Enter valid email addresses (up to 10)' });
    }
    return this.friends.sendEmailInvites(user, parsed.data.emails);
  }

  @Post('requests')
  async sendRequest(@CurrentUser() user: User, @Body() body: unknown) {
    const parsed = FriendRequestBodySchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ error: parsed.error.message });
    }
    if (!this.auth.getUser(parsed.data.targetUserId)) {
      throw new NotFoundException({ error: 'Player not found' });
    }
    try {
      const request = await this.friends.sendRequest(user.id, parsed.data.targetUserId);
      return { request };
    } catch (err) {
      throw new BadRequestException({
        error: publicErrorMessage(err, 'Failed'),
      });
    }
  }

  @Post('requests/:id/respond')
  async respond(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const parsed = FriendRespondBodySchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ error: parsed.error.message });
    }
    const result = await this.friends.respondRequest(user.id, id, parsed.data.accept);
    if (!result.ok) {
      throw new NotFoundException({ error: result.error });
    }
    return { ok: true };
  }

  @Delete('requests/:id')
  async cancelRequest(@CurrentUser() user: User, @Param('id') id: string) {
    const result = await this.friends.cancelRequest(user.id, id);
    if (!result.ok) {
      throw new NotFoundException({ error: result.error });
    }
    return { ok: true };
  }

  @Delete(':friendUserId')
  async removeFriend(@CurrentUser() user: User, @Param('friendUserId') friendUserId: string) {
    const result = await this.friends.removeFriend(user.id, friendUserId);
    if (!result.ok) {
      throw new NotFoundException({ error: result.error });
    }
    return { ok: true };
  }

  @Post('challenge')
  async challenge(@CurrentUser() user: User, @Body() body: unknown) {
    const parsed = ChallengeFriendBodySchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ error: parsed.error.message });
    }
    const challenger = this.auth.getUser(user.id);
    const opponent = this.auth.getUser(parsed.data.friendUserId);
    if (!challenger || !opponent) {
      throw new NotFoundException({ error: 'Player not found' });
    }
    const smallBlind = parsed.data.smallBlind ?? defaultStake.smallBlind;
    const bigBlind = parsed.data.bigBlind ?? defaultStake.bigBlind;
    const buyIn = parsed.data.buyIn ?? defaultStake.buyIn;
    const stakeError = validateStakes(smallBlind, bigBlind, buyIn);
    if (stakeError) {
      throw new BadRequestException({ error: stakeError });
    }
    try {
      const meta = this.rooms.create({
        name: `${challenger.name} vs ${opponent.name}`,
        hostUserId: challenger.id,
        isPrivate: true,
        lobby: parsed.data.lobby,
        config: {
          maxSeats: 2,
          smallBlind,
          bigBlind,
          buyIn,
          turnTimeMs: parsed.data.turnTimeMs ?? 20000,
        },
      });
      const challenge = await this.friends.createChallenge(
        user.id,
        parsed.data.friendUserId,
        meta.id,
        meta.inviteCode,
      );
      return {
        tableId: meta.id,
        inviteCode: meta.inviteCode,
        challengeId: challenge.id,
      };
    } catch (err) {
      throw new BadRequestException({
        error: publicErrorMessage(err, 'Challenge failed'),
      });
    }
  }

  @Post('challenges/:id/join')
  async joinChallenge(@CurrentUser() user: User, @Param('id') id: string) {
    const result = await this.friends.markChallengeJoined(id, user.id);
    if (!result.ok) {
      throw new BadRequestException({ error: result.error });
    }
    return { ok: true };
  }

  @Post('challenges/:id/decline')
  async declineChallenge(@CurrentUser() user: User, @Param('id') id: string) {
    const result = await this.friends.declineChallenge(id, user.id);
    if (!result.ok) {
      throw new NotFoundException({ error: result.error });
    }
    return { ok: true };
  }

  @Post('challenges/:id/cancel')
  async cancelChallenge(@CurrentUser() user: User, @Param('id') id: string) {
    const result = await this.friends.cancelChallenge(id, user.id);
    if (!result.ok) {
      throw new NotFoundException({ error: result.error });
    }
    return { ok: true };
  }

  @Post('challenges/:id/resend')
  async resendChallenge(@CurrentUser() user: User, @Param('id') id: string) {
    const result = await this.friends.resendChallenge(id, user.id);
    if (!result.ok) {
      throw new NotFoundException({ error: result.error });
    }
    return { ok: true };
  }

  @Post('groups')
  async createGroup(@CurrentUser() user: User, @Body() body: unknown) {
    const parsed = CreateFriendGroupBodySchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ error: parsed.error.message });
    }
    try {
      const group = await this.friends.createGroup(
        user.id,
        parsed.data.name,
        parsed.data.memberUserIds,
      );
      return { group };
    } catch (err) {
      throw new BadRequestException({
        error: publicErrorMessage(err, 'Failed'),
      });
    }
  }

  @Patch('groups/:id')
  async updateGroup(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const parsed = UpdateFriendGroupBodySchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ error: parsed.error.message });
    }
    try {
      const group = await this.friends.updateGroup(user.id, id, parsed.data);
      return { group };
    } catch (err) {
      const message = publicErrorMessage(err, 'Failed');
      if (message === 'Crew not found' || message === 'Group not found') {
        throw new NotFoundException({ error: message });
      }
      throw new BadRequestException({ error: message });
    }
  }

  @Delete('groups/:id')
  async deleteGroup(@CurrentUser() user: User, @Param('id') id: string) {
    try {
      await this.friends.deleteGroup(user.id, id);
      return { ok: true };
    } catch (err) {
      const message = publicErrorMessage(err, 'Failed');
      if (message === 'Crew not found' || message === 'Group not found') {
        throw new NotFoundException({ error: message });
      }
      throw new BadRequestException({ error: message });
    }
  }

  @Post('groups/:id/leave')
  async leaveGroup(@CurrentUser() user: User, @Param('id') id: string) {
    try {
      await this.friends.leaveGroup(user.id, id);
      return { ok: true };
    } catch (err) {
      const message = publicErrorMessage(err, 'Failed');
      if (message === 'Crew not found' || message === 'Group not found') {
        throw new NotFoundException({ error: message });
      }
      throw new BadRequestException({ error: message });
    }
  }

  @Post('groups/:id/crew-invites')
  async inviteCrewMember(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const parsed = InviteCrewMemberBodySchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ error: parsed.error.message });
    }
    try {
      const group = await this.friends.inviteToCrew(user.id, id, parsed.data.targetUserId);
      return { group };
    } catch (err) {
      const message = publicErrorMessage(err, 'Failed');
      if (message === 'Crew not found' || message === 'Group not found') {
        throw new NotFoundException({ error: message });
      }
      throw new BadRequestException({ error: message });
    }
  }

  @Post('crew-invites/:id/respond')
  async respondCrewInvite(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const parsed = FriendRespondBodySchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ error: parsed.error.message });
    }
    const result = await this.friends.respondCrewInvite(user.id, id, parsed.data.accept);
    if (!result.ok) {
      throw new NotFoundException({ error: result.error });
    }
    return { ok: true };
  }

  @Delete('crew-invites/:id')
  async cancelCrewInvite(@CurrentUser() user: User, @Param('id') id: string) {
    const result = await this.friends.cancelCrewInvite(user.id, id);
    if (!result.ok) {
      throw new NotFoundException({ error: result.error });
    }
    return { ok: true };
  }

  @Post('groups/:id/invite')
  async inviteGroup(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const parsed = InviteFriendGroupBodySchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({ error: parsed.error.message });
    }
    try {
      const group = await this.friends.requireGroup(id);
      const isInGroup =
        group.ownerUserId === user.id || group.memberUserIds.includes(user.id);
      if (!isInGroup) {
        throw new ForbiddenException({ error: 'You are not in this crew' });
      }

      const existing = this.rooms.findCrewTable(group.id);
      if (existing) {
        return {
          tableId: existing.meta.id,
          inviteCode: existing.meta.inviteCode,
          inviteCount: 0,
          challengeIds: [],
          reused: true,
        };
      }

      const defaultInvitees = [group.ownerUserId, ...group.memberUserIds].filter(
        (mid) => mid !== user.id,
      );
      const inviteeIds = parsed.data.memberUserIds?.length
        ? parsed.data.memberUserIds
        : defaultInvitees;

      // Crew tables always have 9 seats so members can join after the first deal.
      const maxSeats = parsed.data.maxSeats ?? 9;
      const smallBlind = parsed.data.smallBlind ?? defaultStake.smallBlind;
      const bigBlind = parsed.data.bigBlind ?? defaultStake.bigBlind;
      const buyIn = parsed.data.buyIn ?? defaultStake.buyIn;

      const meta = this.rooms.create({
        name: `${group.name}`,
        hostUserId: user.id,
        isPrivate: true,
        // Skip the hosted lobby so members can sit as soon as the table is up.
        lobby: false,
        crewGroupId: group.id,
        config: {
          maxSeats,
          smallBlind,
          bigBlind,
          buyIn,
          turnTimeMs: 20000,
        },
      });

      const challenges = await this.friends.createGroupGameInvites(
        user.id,
        group,
        inviteeIds,
        meta.id,
        meta.inviteCode,
      );

      return {
        tableId: meta.id,
        inviteCode: meta.inviteCode,
        inviteCount: challenges.length,
        challengeIds: challenges.map((c) => c.id),
        reused: false,
      };
    } catch (err) {
      if (err instanceof ForbiddenException) throw err;
      const message = publicErrorMessage(err, 'Invite failed');
      if (message === 'Crew not found' || message === 'Group not found') {
        throw new NotFoundException({ error: message });
      }
      throw new BadRequestException({ error: message });
    }
  }
}
