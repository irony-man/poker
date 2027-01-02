import { Injectable, OnModuleInit, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AuthService } from '../auth/auth.service.js';
import type { AuthStore } from '../auth/auth.store.js';
import type { User } from '../auth/auth.types.js';
import { dataSourceAsQueryable } from '../database/queryable.js';
import { MailService } from '../mail/mail.service.js';
import { playerUserIdsFromResultJson } from '../history/history.store.js';
import { HistoryService } from '../history/history.service.js';
import { PresenceService } from '../presence/presence.service.js';
import { RoomsService } from '../rooms/rooms.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { normalizeInviteEmails, splitInviteTargets } from './email-invites.js';
import { FriendsStore, type Challenge, type FriendProfile } from './friends.store.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrivacyService } from '../account/privacy.service.js';
import { rankSuggestions, type SuggestionReason } from './suggestions.js';

/** Recent hands scanned for "played together" suggestions. */
const SUGGESTION_HAND_SCAN = 200;
export interface EmailInviteOutcome {
  /** New friend requests sent to existing players. */
  requested: number;
  /** They had already asked you, so you are now friends. */
  accepted: number;
  /** Already friends, or your request was already pending. */
  alreadyConnected: number;
  /** Invite emails sent to addresses with no account. */
  emailed: number;
  /** Blocked by the 24h dedupe or daily cap, or failed to send. */
  skipped: number;
}

export interface FriendSuggestionView extends FriendProfile {
  online: boolean;
  mutualCount: number;
  mutualNames: string[];
  handsTogether: number;
  reason: SuggestionReason;
}

@Injectable()
export class FriendsService implements OnModuleInit {
  private store!: FriendsStore;

  constructor(
    private readonly config: ConfigService,
    private readonly auth: AuthService,
    private readonly presence: PresenceService,
    private readonly realtime: RealtimeService,
    private readonly history: HistoryService,
    private readonly mail: MailService,
    @InjectDataSource() private readonly dataSource: DataSource,
    @Optional() private readonly notifications?: NotificationsService,
    @Optional() private readonly rooms?: RoomsService,
    @Optional() private readonly privacy?: PrivacyService,
  ) {
    const dataDir = this.config.get<string>('DATA_DIR') ?? `${process.cwd()}/data`;
    this.store = new FriendsStore(dataDir, dataSourceAsQueryable(this.dataSource));
  }

  onModuleInit(): void {
    this.realtime.setSocialLoader(async (userId) => this.buildSocialSync(userId));
    this.realtime.setFriendIdsLoader(async (userId) => {
      const list = await this.store.listFriends(this.authStore(), userId);
      return list.map((p) => p.userId);
    });
  }

  private authStore(): AuthStore {
    return this.auth.asStore();
  }

  asStore(): FriendsStore {
    return this.store;
  }

  async buildSocialSync(userId: string) {
    const [
      friends,
      incoming,
      outgoing,
      pendingChallenges,
      outgoingChallenges,
      groups,
      incomingCrewInvites,
    ] = await Promise.all([
        this.listFriends(userId),
        this.listIncomingRequests(userId),
        this.listOutgoingRequests(userId),
        this.listPendingChallenges(userId),
        this.listOutgoingChallenges(userId),
        this.listGroups(userId),
        this.listIncomingCrewInvites(userId),
      ]);
    this.releaseExpiredInviteSeats();
    return {
      type: 'social_sync' as const,
      friends,
      incoming,
      outgoing,
      pendingChallenges,
      outgoingChallenges,
      groups,
      incomingCrewInvites,
    };
  }

  private async notifyUsers(...userIds: Array<string | null | undefined>): Promise<void> {
    const unique = new Set(userIds.filter((id): id is string => Boolean(id)));
    await Promise.all([...unique].map((id) => this.realtime.pushSocial(id)));
  }

  private nameOf(userId: string): string {
    return this.auth.getUser(userId)?.name ?? 'A player';
  }

  private releaseTableInviteSeat(tableId: string | null | undefined, userId: string): void {
    if (!tableId) return;
    this.rooms?.get(tableId)?.releaseInviteSeat(userId);
  }

  private releaseExpiredInviteSeats(): void {
    for (const invite of this.store.takeExpiredTableInvites()) {
      this.releaseTableInviteSeat(invite.tableId, invite.challengedId);
    }
  }

  /** Deep link mirroring `challengeInvitePath` on the web. */
  private challengeHref(c: Challenge): string {
    const q = c.inviteCode ? `?invite=${encodeURIComponent(c.inviteCode)}` : '';
    if ((c.kind === 'contest' || c.contestId) && c.contestId) return `/contest/${c.contestId}`;
    if ((c.kind === 'ludo' || c.ludoId) && c.ludoId) return `/ludo/${c.ludoId}${q}`;
    if ((c.kind === 'snakes' || c.snakesId) && c.snakesId) return `/snakes/${c.snakesId}${q}`;
    if ((c.kind === 'memory' || c.memoryId) && c.memoryId) return `/memory/${c.memoryId}${q}`;
    if ((c.kind === 'courtpiece' || c.courtpieceId) && c.courtpieceId) return `/court-piece/${c.courtpieceId}${q}`;
    if (c.tableId) return `/table/${c.tableId}${q}`;
    return '/friends?tab=pending';
  }

  private async notifyChallengeInvite(challenge: Challenge): Promise<void> {
    if (!this.notifications) return;
    const host = this.nameOf(challenge.challengerId);
    await this.notifications.notify(challenge.challengedId, {
      type:
        !challenge.kind || challenge.kind === 'table'
          ? 'table_invite'
          : 'challenge_invite',
      title: challenge.groupName ?? 'Game invite',
      body: `${host} invited you to play`,
      href: this.challengeHref(challenge),
      actorUserId: challenge.challengerId,
      payload: { challengeId: challenge.id, kind: challenge.kind ?? 'table' },
      dedupeKey: `challenge:${challenge.id}`,
    });
  }

  countFriends(userId: string): Promise<number> {
    return this.store.countFriends(userId);
  }

  getRelationship(viewerId: string, targetId: string) {
    return this.store.getRelationship(viewerId, targetId);
  }

  headsUpTableIds(
    tableIds: string[],
    metas: Map<string, { name: string; maxSeats: number; isPrivate: boolean }>,
  ) {
    return this.store.headsUpTableIds(tableIds, metas);
  }

  pendingHeadsUpChallenge(fromUserId: string, toUserId: string) {
    return this.store.pendingHeadsUpChallenge(fromUserId, toUserId);
  }

  async listFriends(userId: string) {
    const list = await this.store.listFriends(this.authStore(), userId);
    return list.map((p) => {
      const seat = this.rooms?.locateSeated?.(p.userId) ?? null;
      const subject = this.auth.getUser(p.userId);
      const showOnline = subject ? subject.privacy?.showOnlineStatus !== false : true;
      return {
        ...p,
        online: showOnline && this.presence.isOnline(p.userId),
        playing: seat
          ? { tableId: seat.tableId, name: seat.name, isPrivate: seat.isPrivate }
          : null,
      };
    });
  }

  listIncomingRequests(userId: string) {
    return this.store.listIncomingRequests(this.authStore(), userId);
  }

  listOutgoingRequests(userId: string) {
    return this.store.listOutgoingRequests(this.authStore(), userId);
  }

  async listPendingChallenges(userId: string) {
    const list = await this.store.listPendingChallenges(this.authStore(), userId);
    this.releaseExpiredInviteSeats();
    return list;
  }

  async listOutgoingChallenges(userId: string) {
    const list = await this.store.listOutgoingChallenges(this.authStore(), userId);
    this.releaseExpiredInviteSeats();
    return list;
  }

  listGroups(userId: string) {
    return this.store.listGroups(this.authStore(), userId);
  }

  async isCrewMember(groupId: string, userId: string): Promise<boolean> {
    try {
      const group = await this.store.requireGroup(groupId);
      return group.ownerUserId === userId || group.memberUserIds.includes(userId);
    } catch {
      return false;
    }
  }

  /** Live crew tables the viewer can join, like an ongoing group call. */
  async listActiveCrewTables(userId: string) {
    if (!this.rooms) return [];
    const groups = await this.listGroups(userId);
    const byId = new Map(groups.map((group) => [group.id, group]));
    const tables = [];
    for (const room of this.rooms.listCrewTables()) {
      const groupId = room.meta.crewGroupId;
      if (!groupId) continue;
      const group = byId.get(groupId);
      if (!group) continue;
      const street = room.state.street;
      tables.push({
        groupId,
        groupName: group.name,
        tableId: room.meta.id,
        inviteCode: room.meta.inviteCode,
        seatedCount: room.seatedCount(),
        maxSeats: room.meta.config.maxSeats,
        handInProgress: street !== 'waiting' && street !== 'payout',
        lobby: room.isLobby(),
        players: room.seatedPlayers(),
      });
    }
    return tables;
  }

  listIncomingCrewInvites(userId: string) {
    return this.store.listIncomingCrewInvites(this.authStore(), userId);
  }

  searchUsers(query: string, excludeUserId: string) {
    const rows = this.store.searchUsers(this.authStore(), query, excludeUserId);
    if (!this.privacy) return rows;
    return rows.filter((user) => !this.privacy!.isBlockedEitherWay(excludeUserId, user.id));
  }

  private async handsTogetherCounts(userId: string): Promise<Map<string, number>> {
    const counts = new Map<string, number>();
    const hands = await this.history.listHandsForUser(userId, SUGGESTION_HAND_SCAN);
    for (const hand of hands) {
      for (const id of playerUserIdsFromResultJson(hand.resultJson)) {
        if (id === userId) continue;
        counts.set(id, (counts.get(id) ?? 0) + 1);
      }
    }
    return counts;
  }

  async listSuggestions(userId: string): Promise<FriendSuggestionView[]> {
    const [mutual, exclude, handsTogether] = await Promise.all([
      this.store.mutualFriendCandidates(userId),
      this.store.suggestionExclusions(userId),
      this.handsTogetherCounts(userId).catch(() => new Map<string, number>()),
    ]);
    const auth = this.authStore();
    for (const id of new Set([...mutual.keys(), ...handsTogether.keys()])) {
      if (!auth.getUser(id)) exclude.add(id);
    }
    const ranked = rankSuggestions({
      mutual,
      handsTogether,
      exclude,
      nameOf: (id) => auth.getUser(id)?.name ?? id,
    });
    const out: FriendSuggestionView[] = [];
    for (const s of ranked) {
      const user = auth.getUser(s.userId);
      if (!user) continue;
      if (this.privacy && (!this.privacy.allowsSuggestions(user) || this.privacy.isBlockedEitherWay(userId, user.id))) {
        continue;
      }
      const mutualNames = s.mutualFriendIds
        .map((id) => auth.getUser(id)?.name)
        .filter((n): n is string => Boolean(n))
        .sort((a, b) => a.localeCompare(b))
        .slice(0, 2);
      out.push({
        userId: user.id,
        name: user.name,
        username: user.username,
        avatarId: user.avatarId,
        avatarUrl: user.avatarUrl,
        online: this.presence.isOnline(user.id),
        mutualCount: s.mutualFriendIds.length,
        mutualNames,
        handsTogether: s.handsTogether,
        reason: s.reason,
      });
    }
    return out;
  }

  dismissSuggestion(userId: string, targetUserId: string) {
    return this.store.dismissSuggestion(userId, targetUserId);
  }

  async friendLink(userId: string): Promise<{ code: string; url: string }> {
    const code = await this.store.getOrCreateFriendLink(userId);
    return { code, url: this.mail.webLink(`/f/${code}`) };
  }

  /** Public owner card for the `/f/:code` landing page. */
  async friendLinkOwner(code: string) {
    const ownerId = await this.store.resolveFriendLink(code);
    const owner = ownerId ? this.auth.getUser(ownerId) : null;
    if (!owner) return null;
    return {
      userId: owner.id,
      username: owner.username,
      name: owner.name,
      avatarId: owner.avatarId,
      avatarUrl: owner.avatarUrl,
    };
  }

  async redeemFriendLink(visitor: User, code: string) {
    const result = await this.store.redeemFriendLink(visitor.id, code);
    if (result.ok && result.result === 'friends') {
      await this.notifyUsers(result.ownerId, visitor.id);
      if (this.notifications && result.ownerId) {
        await this.notifications.notify(result.ownerId, {
          type: 'friend_accepted',
          title: 'New friend',
          body: `${visitor.name} joined via your friend link and is now your friend`,
          href: '/friends',
          actorUserId: visitor.id,
          dedupeKey: `friend_link:${result.ownerId}:${visitor.id}`,
        });
      }
    }
    return result;
  }

  /**
   * Verified emails of existing players get an in-app friend request. Every
   * other address gets the invite email. All addresses count toward the daily cap.
   */
  async sendEmailInvites(user: User, emails: string[]): Promise<EmailInviteOutcome> {
    const normalized = normalizeInviteEmails(emails, user.email);
    const allowed = await this.store.recordEmailInvites(user.id, normalized);
    const auth = this.authStore();
    const { users, unknown } = splitInviteTargets(
      allowed,
      (email) => auth.getUserByVerifiedEmail(email)?.id,
    );

    const outcome: EmailInviteOutcome = {
      requested: 0,
      accepted: 0,
      alreadyConnected: 0,
      emailed: 0,
      skipped: 0,
    };
    const notified: string[] = [];
    for (const { userId } of users) {
      if (userId === user.id) continue;
      try {
        const result = await this.store.requestFriendship(user.id, userId);
        if (result === 'requested') outcome.requested += 1;
        else if (result === 'accepted') outcome.accepted += 1;
        else outcome.alreadyConnected += 1;
        if (result === 'requested' || result === 'accepted') notified.push(userId);
      } catch (err) {
        console.error('[friends] invite friend request failed', err);
      }
    }
    if (notified.length > 0) await this.notifyUsers(user.id, ...notified);

    if (unknown.length > 0) {
      const { url } = await this.friendLink(user.id);
      for (const to of unknown) {
        try {
          await this.mail.sendFriendInvite(to, user.name, url);
          outcome.emailed += 1;
        } catch (err) {
          console.error('[friends] invite email failed', err);
        }
      }
    }

    outcome.skipped =
      normalized.length -
      outcome.requested -
      outcome.accepted -
      outcome.alreadyConnected -
      outcome.emailed;
    return outcome;
  }

  async sendRequest(fromUserId: string, toUserId: string) {
    const request = await this.store.sendRequest(fromUserId, toUserId);
    await this.notifyUsers(fromUserId, toUserId);
    if (this.notifications) {
      await this.notifications.notify(toUserId, {
        type: 'friend_request',
        title: 'Friend request',
        body: `${this.nameOf(fromUserId)} wants to add you`,
        href: '/friends?tab=pending',
        actorUserId: fromUserId,
        payload: { requestId: request.id },
        dedupeKey: `friend_request:${request.id}`,
      });
    }
    return request;
  }

  async respondRequest(userId: string, requestId: string, accept: boolean) {
    const result = await this.store.respondRequest(userId, requestId, accept);
    if (result.ok) {
      await this.notifyUsers(result.fromUserId, result.toUserId);
      if (accept && this.notifications) {
        await this.notifications.notify(result.fromUserId, {
          type: 'friend_accepted',
          title: 'Friend request accepted',
          body: `${this.nameOf(result.toUserId)} is now your friend`,
          href: '/friends',
          actorUserId: result.toUserId,
          payload: { requestId },
          dedupeKey: `friend_accepted:${requestId}`,
        });
      }
    }
    return result;
  }

  async cancelRequest(userId: string, requestId: string) {
    const result = await this.store.cancelRequest(userId, requestId);
    if (result.ok) {
      await this.notifyUsers(result.fromUserId, result.toUserId);
    }
    return result;
  }

  async removeFriend(userId: string, friendUserId: string) {
    const result = await this.store.removeFriend(userId, friendUserId);
    if (result.ok) {
      this.releaseExpiredInviteSeats();
      await this.notifyUsers(userId, friendUserId);
    }
    return result;
  }

  async purgeUser(userId: string) {
    const friendIds = await this.store.purgeUser(userId);
    await this.notifyUsers(...friendIds);
    return friendIds;
  }

  async createChallenge(
    challengerId: string,
    challengedId: string,
    tableId: string,
    inviteCode: string,
    extra?: { groupId?: string; groupName?: string },
  ) {
    const challenged = this.auth.getUser(challengedId);
    if (challenged && this.privacy) {
      const rel = await this.getRelationship(challengerId, challengedId);
      const friends = rel.relationship === 'friends';
      if (!this.privacy.canReceiveInvite(challengerId, challenged, friends, 'challenge')) {
        throw new Error('This player is not accepting challenges');
      }
    }
    const challenge = await this.store.createChallenge(
      challengerId,
      challengedId,
      tableId,
      inviteCode,
      extra,
    );
    await this.notifyUsers(challengerId, challengedId);
    await this.notifyChallengeInvite(challenge);
    return challenge;
  }

  async createFriendInvites(
    hostUserId: string,
    friendUserIds: string[],
    target:
      | { kind: 'table'; tableId: string; inviteCode: string }
      | { kind: 'contest'; contestId: string; inviteCode: string }
      | { kind: 'ludo'; ludoId: string; inviteCode: string }
      | { kind: 'snakes'; snakesId: string; inviteCode: string }
      | { kind: 'memory'; memoryId: string; inviteCode: string }
      | { kind: 'courtpiece'; courtpieceId: string; inviteCode: string },
  ) {
    const allowed: string[] = [];
    for (const friendId of friendUserIds) {
      const other = this.auth.getUser(friendId);
      if (!other || !this.privacy) {
        allowed.push(friendId);
        continue;
      }
      const rel = await this.getRelationship(hostUserId, friendId);
      const kind = target.kind === 'table' ? 'table' : 'challenge';
      if (this.privacy.canReceiveInvite(hostUserId, other, rel.relationship === 'friends', kind)) {
        allowed.push(friendId);
      }
    }
    const result = await this.store.createFriendInvites(hostUserId, allowed, target);
    await this.notifyUsers(hostUserId, ...friendUserIds);
    for (const challenge of result) await this.notifyChallengeInvite(challenge);
    return result;
  }

  async markChallengeJoined(challengeId: string, userId: string) {
    const result = await this.store.markChallengeJoined(challengeId, userId);
    if (result.ok) {
      await this.notifyUsers(userId, result.challengerId);
      if (this.notifications && result.challengerId !== userId) {
        await this.notifications.notify(result.challengerId, {
          type: 'challenge_accepted',
          title: 'Invite accepted',
          body: `${this.nameOf(userId)} joined your game`,
          href: '/friends',
          actorUserId: userId,
          payload: { challengeId },
          dedupeKey: `challenge_accepted:${challengeId}`,
        });
      }
    }
    return result;
  }

  async declineChallenge(challengeId: string, userId: string) {
    const result = await this.store.declineChallenge(challengeId, userId);
    if (result.ok) {
      this.releaseTableInviteSeat(result.tableId, result.challengedId);
      this.releaseExpiredInviteSeats();
      await this.notifyUsers(userId, result.challengerId);
      if (this.notifications && result.challengerId !== userId) {
        await this.notifications.notify(result.challengerId, {
          type: 'challenge_invite',
          title: 'Invite declined',
          body: `${this.nameOf(userId)} declined your game invite`,
          href: '/friends',
          actorUserId: userId,
          payload: { challengeId },
          dedupeKey: `challenge_declined:${challengeId}`,
        });
      }
    }
    return result;
  }

  async cancelChallenge(challengeId: string, userId: string) {
    const result = await this.store.cancelChallenge(challengeId, userId);
    if (result.ok) {
      this.releaseTableInviteSeat(result.tableId, result.challengedId);
      this.releaseExpiredInviteSeats();
      await this.notifyUsers(result.challengerId, result.challengedId);
      if (this.notifications && result.challengedId !== userId) {
        await this.notifications.notify(result.challengedId, {
          type: 'challenge_invite',
          title: 'Invite cancelled',
          body: `${this.nameOf(userId)} cancelled the game invite`,
          href: '/friends',
          actorUserId: userId,
          payload: { challengeId },
          dedupeKey: `challenge_cancelled:${challengeId}`,
        });
      }
    }
    return result;
  }

  async resendChallenge(challengeId: string, userId: string) {
    const result = await this.store.resendChallenge(challengeId, userId);
    if (result.ok) {
      await this.notifyUsers(result.challengerId, result.challengedId);
    }
    return result;
  }

  async setChallengeSeats(seatsById: Record<string, number>) {
    await this.store.setChallengeSeats(seatsById);
    const users = await this.store.challengeParticipantIds(Object.keys(seatsById));
    await this.notifyUsers(...users);
  }

  async createGroup(ownerUserId: string, name: string, memberUserIds: string[]) {
    const group = await this.store.createGroup(this.authStore(), ownerUserId, name, memberUserIds);
    const inviteeIds = (group.pendingInvites ?? []).map((invite) => invite.to.userId);
    await this.notifyUsers(ownerUserId, ...inviteeIds);
    for (const invite of group.pendingInvites ?? []) {
      await this.notifyCrewInvite(invite.id, ownerUserId, invite.to.userId, group.id, group.name);
    }
    return group;
  }

  async inviteToCrew(fromUserId: string, groupId: string, toUserId: string) {
    const { invite, group } = await this.store.inviteToCrew(
      this.authStore(),
      fromUserId,
      groupId,
      toUserId,
    );
    await this.notifyUsers(fromUserId, toUserId);
    await this.notifyCrewInvite(invite.id, fromUserId, toUserId, group.id, group.name);
    return group;
  }

  async respondCrewInvite(userId: string, inviteId: string, accept: boolean) {
    const result = await this.store.respondCrewInvite(this.authStore(), userId, inviteId, accept);
    if (result.ok) {
      const group = this.store.getGroup(result.groupId);
      await this.notifyUsers(
        result.fromUserId,
        result.toUserId,
        ...(group ? group.memberUserIds : []),
      );
      if (accept && this.notifications) {
        await this.notifications.notify(result.fromUserId, {
          type: 'crew_accepted',
          title: 'Crew invite accepted',
          body: `${this.nameOf(result.toUserId)} joined ${result.groupName}`,
          href: '/crew',
          actorUserId: result.toUserId,
          payload: { inviteId, groupId: result.groupId },
          dedupeKey: `crew_accepted:${inviteId}`,
        });
      }
    }
    return result;
  }

  async cancelCrewInvite(userId: string, inviteId: string) {
    const result = await this.store.cancelCrewInvite(userId, inviteId);
    if (result.ok) {
      await this.notifyUsers(result.fromUserId, result.toUserId);
    }
    return result;
  }

  async leaveGroup(userId: string, groupId: string) {
    const before = await this.store.requireGroup(groupId);
    const group = await this.store.leaveGroup(userId, groupId);
    await this.notifyUsers(userId, before.ownerUserId, ...before.memberUserIds);
    return group;
  }

  private async notifyCrewInvite(
    inviteId: string,
    fromUserId: string,
    toUserId: string,
    groupId: string,
    groupName: string,
  ): Promise<void> {
    if (!this.notifications) return;
    await this.notifications.notify(toUserId, {
      type: 'crew_invite',
      title: 'Crew invite',
      body: `${this.nameOf(fromUserId)} invited you to ${groupName}`,
      href: '/crew',
      actorUserId: fromUserId,
      payload: { inviteId, groupId },
      dedupeKey: `crew_invite:${inviteId}`,
    });
  }

  async updateGroup(
    userId: string,
    groupId: string,
    patch: { name?: string; memberUserIds?: string[] },
  ) {
    const before = await this.store.requireGroup(groupId);
    const group = await this.store.updateGroup(this.authStore(), userId, groupId, patch);
    const oldMembers = [before.ownerUserId, ...before.memberUserIds];
    const newMembers = [group.ownerUserId, ...group.members.map((m) => m.userId)];
    await this.notifyUsers(...oldMembers, ...newMembers);
    return group;
  }

  async deleteGroup(userId: string, groupId: string) {
    const before = await this.store.requireGroup(groupId);
    const pendingIds =
      (await this.listGroups(userId)).find((g) => g.id === groupId)?.pendingInvites?.map(
        (invite) => invite.to.userId,
      ) ?? [];
    await this.store.deleteGroup(userId, groupId);
    const live = this.rooms?.findCrewTable(groupId);
    if (live) this.rooms?.destroy(live.meta.id, 'Crew deleted');
    await this.notifyUsers(before.ownerUserId, ...before.memberUserIds, ...pendingIds);
  }

  requireGroup(groupId: string) {
    return this.store.requireGroup(groupId);
  }

  async createGroupGameInvites(
    hostUserId: string,
    group: import('./friends.store.js').FriendGroup,
    inviteeIds: string[],
    tableId: string,
    inviteCode: string,
  ) {
    const challenges = await this.store.createGroupGameInvites(
      hostUserId,
      group,
      inviteeIds,
      tableId,
      inviteCode,
    );
    await this.notifyUsers(hostUserId, ...inviteeIds);
    for (const challenge of challenges) await this.notifyChallengeInvite(challenge);
    return challenges;
  }
}
