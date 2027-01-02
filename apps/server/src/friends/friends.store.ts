import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { customAlphabet, nanoid } from 'nanoid';
import type { AuthStore } from '../auth/auth.store.js';
import type { User } from '../auth/auth.types.js';
import type { Queryable } from '../database/queryable.js';

export type FriendRequestStatus = 'pending' | 'accepted' | 'declined';

export interface FriendRequest {
  id: string;
  fromUserId: string;
  toUserId: string;
  status: FriendRequestStatus;
  createdAt: number;
}

export type ChallengeKind = 'table' | 'contest' | 'ludo' | 'snakes' | 'memory' | 'courtpiece';

export interface Challenge {
  id: string;
  challengerId: string;
  challengedId: string;
  /** Cash/private table id (empty string for contest / arcade invites). */
  tableId: string;
  /** Contest registration invite target. */
  contestId?: string;
  /** Ludo board id — clients deep-link to `/ludo/{id}?invite=`. */
  ludoId?: string;
  /** Snakes & Ladders board id. */
  snakesId?: string;
  /** Memory Match board id. */
  memoryId?: string;
  /** Court Piece board id. */
  courtpieceId?: string;
  inviteCode: string;
  /** Defaults to table when omitted (legacy snapshots). */
  kind?: ChallengeKind;
  status: 'pending' | 'joined' | 'expired' | 'declined';
  createdAt: number;
  /** Present when this challenge was created via a group quick-invite. */
  groupId?: string;
  groupName?: string;
  /** Reserved table seat for a private-table invite. */
  seat?: number;
  /** Heads-up challenge from the profile Challenge action. Absent on table invites. */
  headsUp?: boolean;
}

export interface FriendGroup {
  id: string;
  ownerUserId: string;
  name: string;
  /** Friend user ids excluding owner. */
  memberUserIds: string[];
  createdAt: number;
}

export type CrewInviteStatus = 'pending' | 'accepted' | 'declined' | 'cancelled';

/** Pending membership invite for a crew (friend group). */
export interface CrewInvite {
  id: string;
  groupId: string;
  fromUserId: string;
  toUserId: string;
  status: CrewInviteStatus;
  createdAt: number;
}

export const MAX_CREW_FRIENDS = 8;

interface SocialSnapshot {
  requests: FriendRequest[];
  friendships: [string, string][];
  challenges: Challenge[];
  groups?: FriendGroup[];
  crewInvites?: CrewInvite[];
  /** Per-user ids hidden from "People you may know". */
  dismissedSuggestions?: Record<string, string[]>;
  /** userId -> personal friend link code. */
  friendLinks?: Record<string, string>;
  /** Per-user email invites sent in the last 24 hours. */
  emailInviteLog?: Record<string, EmailInviteLogEntry[]>;
}

interface EmailInviteLogEntry {
  email: string;
  at: number;
}

/** Oldest dismissals drop off past this many per user. */
const MAX_DISMISSED_SUGGESTIONS = 500;

export const EMAIL_INVITE_WINDOW_MS = 24 * 60 * 60 * 1000;
export const EMAIL_INVITE_DAILY_CAP = 20;

const newFriendLinkCode = customAlphabet(
  'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789',
  8,
);

export type FriendLinkRedeemResult = 'friends' | 'already_friends';

export interface FriendProfile {
  userId: string;
  name: string;
  /** Login handle (same as name today); used for public profile URLs. */
  username?: string;
  avatarId: number;
  avatarUrl: string | null;
}

export interface PendingRequestView {
  id: string;
  from: FriendProfile;
  createdAt: number;
}

/** Outgoing friend request (viewer is the sender). */
export interface OutgoingRequestView {
  id: string;
  to: FriendProfile;
  createdAt: number;
}

export interface PendingChallengeView {
  id: string;
  challenger: FriendProfile;
  kind: ChallengeKind;
  tableId: string | null;
  contestId: string | null;
  ludoId: string | null;
  snakesId: string | null;
  memoryId: string | null;
  courtpieceId: string | null;
  inviteCode: string;
  createdAt: number;
  expiresAt: number;
  seat: number | null;
  groupId?: string;
  groupName?: string;
}

/** Outgoing game invite (viewer is the challenger). */
export interface OutgoingChallengeView {
  id: string;
  challenged: FriendProfile;
  kind: ChallengeKind;
  tableId: string | null;
  contestId: string | null;
  ludoId: string | null;
  snakesId: string | null;
  memoryId: string | null;
  courtpieceId: string | null;
  inviteCode: string;
  createdAt: number;
  expiresAt: number;
  seat: number | null;
  groupId?: string;
  groupName?: string;
}

export interface CrewPendingInviteView {
  id: string;
  to: FriendProfile;
  createdAt: number;
}

export interface IncomingCrewInviteView {
  id: string;
  groupId: string;
  groupName: string;
  from: FriendProfile;
  createdAt: number;
}

export interface FriendGroupView {
  id: string;
  name: string;
  ownerUserId: string;
  isOwner: boolean;
  members: FriendProfile[];
  createdAt: number;
  /** Present for the crew owner: friends who have not accepted yet. */
  pendingInvites?: CrewPendingInviteView[];
}

function pairKey(a: string, b: string): [string, string] {
  return a < b ? [a, b] : [b, a];
}

/** Game invites / challenges auto-drop if unanswered. */
export const CHALLENGE_TTL_MS = 2 * 60 * 1000;

/** Social graph — Postgres (social_store) when pool is set, else data/social.json. */
export class FriendsStore {
  private requests: FriendRequest[] = [];
  private friendships = new Set<string>();
  private challenges: Challenge[] = [];
  private expiredTableInvites: { tableId: string; challengedId: string }[] = [];
  private groups: FriendGroup[] = [];
  private crewInvites: CrewInvite[] = [];
  private dismissedSuggestions: Record<string, string[]> = {};
  private friendLinks: Record<string, string> = {};
  private emailInviteLog: Record<string, EmailInviteLogEntry[]> = {};
  private loaded = false;
  private readonly filePath: string;
  private pool: Queryable | null = null;

  constructor(dataDir = path.join(process.cwd(), 'data'), pool: Queryable | null = null) {
    this.filePath = path.join(dataDir, 'social.json');
    this.pool = pool;
  }

  setPool(pool: Queryable | null): void {
    this.pool = pool;
  }

  private async ensureLoaded(): Promise<void> {
    if (this.loaded) return;
    if (this.pool) {
      await this.loadFromPostgres();
    } else {
      await this.loadFromFile();
    }
    this.loaded = true;
  }

  private applySnapshot(snap: SocialSnapshot): void {
    this.requests = snap.requests ?? [];
    this.friendships = new Set((snap.friendships ?? []).map(([a, b]) => `${a}:${b}`));
    this.challenges = snap.challenges ?? [];
    this.groups = snap.groups ?? [];
    this.crewInvites = snap.crewInvites ?? [];
    this.dismissedSuggestions = snap.dismissedSuggestions ?? {};
    this.friendLinks = snap.friendLinks ?? {};
    this.emailInviteLog = snap.emailInviteLog ?? {};
  }

  private snapshot(): SocialSnapshot {
    return {
      requests: this.requests,
      friendships: [...this.friendships].map((k) => {
        const [a, b] = k.split(':');
        return [a!, b!] as [string, string];
      }),
      challenges: this.challenges,
      groups: this.groups,
      crewInvites: this.crewInvites,
      dismissedSuggestions: this.dismissedSuggestions,
      friendLinks: this.friendLinks,
      emailInviteLog: this.emailInviteLog,
    };
  }

  private async loadFromFile(): Promise<void> {
    await mkdir(path.dirname(this.filePath), { recursive: true });
    try {
      const raw = await readFile(this.filePath, 'utf8');
      this.applySnapshot(JSON.parse(raw) as SocialSnapshot);
    } catch {
      this.applySnapshot({ requests: [], friendships: [], challenges: [], groups: [], crewInvites: [] });
    }
  }

  private async loadFromPostgres(): Promise<void> {
    if (!this.pool) return;
    const res = await this.pool.query(
      `SELECT payload FROM social_store WHERE id = 'default'`,
    );
    const row = (res.rows[0] as { payload?: SocialSnapshot } | undefined);
    if (row?.payload) {
      this.applySnapshot(row.payload);
    } else {
      this.applySnapshot({ requests: [], friendships: [], challenges: [], groups: [], crewInvites: [] });
      await this.persist();
    }
  }

  private async persist(): Promise<void> {
    const snap = this.snapshot();
    if (this.pool) {
      await this.pool.query(
        `INSERT INTO social_store (id, payload, updated_at)
         VALUES ('default', $1::jsonb, NOW())
         ON CONFLICT (id) DO UPDATE SET
           payload = EXCLUDED.payload,
           updated_at = NOW()`,
        [JSON.stringify(snap)],
      );
      return;
    }
    await mkdir(path.dirname(this.filePath), { recursive: true });
    await writeFile(this.filePath, JSON.stringify(snap, null, 2), 'utf8');
  }

  private profile(auth: AuthStore, userId: string): FriendProfile | null {
    const user = auth.getUser(userId);
    if (!user) return null;
    return {
      userId: user.id,
      name: user.name,
      username: user.username,
      avatarId: user.avatarId,
      avatarUrl: user.avatarUrl,
    };
  }

  private areFriends(a: string, b: string): boolean {
    const [x, y] = pairKey(a, b);
    return this.friendships.has(`${x}:${y}`);
  }

  async sendRequest(fromUserId: string, toUserId: string): Promise<FriendRequest> {
    await this.ensureLoaded();
    if (fromUserId === toUserId) {
      throw new Error('Cannot add yourself');
    }
    if (this.areFriends(fromUserId, toUserId)) {
      throw new Error('Already friends');
    }
    const existing = this.requests.find(
      (r) =>
        r.status === 'pending' &&
        ((r.fromUserId === fromUserId && r.toUserId === toUserId) ||
          (r.fromUserId === toUserId && r.toUserId === fromUserId)),
    );
    if (existing) {
      throw new Error('Friend request already pending');
    }

    const req: FriendRequest = {
      id: nanoid(10),
      fromUserId,
      toUserId,
      status: 'pending',
      createdAt: Date.now(),
    };
    this.requests.push(req);
    await this.persist();
    return req;
  }

  async respondRequest(
    userId: string,
    requestId: string,
    accept: boolean,
  ): Promise<{ ok: true; fromUserId: string; toUserId: string } | { ok: false; error: string }> {
    await this.ensureLoaded();
    const req = this.requests.find((r) => r.id === requestId);
    if (!req || req.toUserId !== userId || req.status !== 'pending') {
      return { ok: false, error: 'Request not found' };
    }
    const fromUserId = req.fromUserId;
    const toUserId = req.toUserId;
    req.status = accept ? 'accepted' : 'declined';
    if (accept) {
      const [a, b] = pairKey(req.fromUserId, req.toUserId);
      this.friendships.add(`${a}:${b}`);
    }
    await this.persist();
    return { ok: true, fromUserId, toUserId };
  }

  /**
   * Drop every social edge involving this user. Returns former friend ids
   * so callers can push a fresh social_sync.
   */
  async purgeUser(userId: string): Promise<string[]> {
    await this.ensureLoaded();
    const friendIds: string[] = [];
    for (const key of [...this.friendships]) {
      const [a, b] = key.split(':');
      if (a === userId && b) {
        friendIds.push(b);
        this.friendships.delete(key);
      } else if (b === userId && a) {
        friendIds.push(a);
        this.friendships.delete(key);
      }
    }
    this.requests = this.requests.filter(
      (r) => r.fromUserId !== userId && r.toUserId !== userId,
    );
    this.challenges = this.challenges.filter(
      (c) => c.challengerId !== userId && c.challengedId !== userId,
    );
    this.groups = this.groups.filter((g) => g.ownerUserId !== userId);
    for (const g of this.groups) {
      g.memberUserIds = g.memberUserIds.filter((id) => id !== userId);
    }
    this.crewInvites = this.crewInvites.filter(
      (invite) =>
        invite.fromUserId !== userId &&
        invite.toUserId !== userId &&
        this.groups.some((g) => g.id === invite.groupId),
    );
    delete this.dismissedSuggestions[userId];
    for (const [ownerId, ids] of Object.entries(this.dismissedSuggestions)) {
      this.dismissedSuggestions[ownerId] = ids.filter((id) => id !== userId);
    }
    delete this.friendLinks[userId];
    delete this.emailInviteLog[userId];
    await this.persist();
    return friendIds;
  }

  async getOrCreateFriendLink(userId: string): Promise<string> {
    await this.ensureLoaded();
    const existing = this.friendLinks[userId];
    if (existing) return existing;
    const taken = new Set(Object.values(this.friendLinks));
    let code = newFriendLinkCode();
    while (taken.has(code)) code = newFriendLinkCode();
    this.friendLinks[userId] = code;
    await this.persist();
    return code;
  }

  async resolveFriendLink(code: string): Promise<string | null> {
    await this.ensureLoaded();
    if (!code) return null;
    for (const [userId, c] of Object.entries(this.friendLinks)) {
      if (c === code) return userId;
    }
    return null;
  }

  /**
   * Visitor accepted the owner's friend link. Sharing the link is the owner's
   * consent, so this makes them friends and closes any pending request between them.
   */
  async redeemFriendLink(
    visitorId: string,
    code: string,
  ): Promise<
    | { ok: true; ownerId: string; result: FriendLinkRedeemResult }
    | { ok: false; error: string }
  > {
    const ownerId = await this.resolveFriendLink(code);
    if (!ownerId) return { ok: false, error: 'Invite link not found' };
    if (ownerId === visitorId) return { ok: false, error: 'This is your own link' };
    if (this.areFriends(ownerId, visitorId)) {
      return { ok: true, ownerId, result: 'already_friends' };
    }
    for (const req of [
      this.findPendingRequest(ownerId, visitorId),
      this.findPendingRequest(visitorId, ownerId),
    ]) {
      if (req) req.status = 'accepted';
    }
    this.addFriendship(ownerId, visitorId);
    await this.persist();
    return { ok: true, ownerId, result: 'friends' };
  }

  private findPendingRequest(fromUserId: string, toUserId: string): FriendRequest | undefined {
    return this.requests.find(
      (r) => r.status === 'pending' && r.fromUserId === fromUserId && r.toUserId === toUserId,
    );
  }

  /**
   * Ask `toId` to be friends. Accepts instead when `toId` already asked
   * `fromId`. Never throws for an existing friendship or pending request.
   */
  async requestFriendship(
    fromId: string,
    toId: string,
  ): Promise<'requested' | 'accepted' | 'pending' | 'already_friends'> {
    await this.ensureLoaded();
    if (fromId === toId) throw new Error('Cannot add yourself');
    if (this.areFriends(fromId, toId)) return 'already_friends';
    const theirs = this.findPendingRequest(toId, fromId);
    if (theirs) {
      theirs.status = 'accepted';
      this.addFriendship(fromId, toId);
      await this.persist();
      return 'accepted';
    }
    if (this.findPendingRequest(fromId, toId)) return 'pending';
    await this.sendRequest(fromId, toId);
    return 'requested';
  }

  private addFriendship(a: string, b: string): void {
    const [x, y] = pairKey(a, b);
    this.friendships.add(`${x}:${y}`);
  }

  /**
   * Log email invites and return the addresses allowed to send now. Skips
   * repeats within 24 hours and stops at the daily cap.
   */
  async recordEmailInvites(
    userId: string,
    emails: string[],
    now: number = Date.now(),
  ): Promise<string[]> {
    await this.ensureLoaded();
    const cutoff = now - EMAIL_INVITE_WINDOW_MS;
    const log = (this.emailInviteLog[userId] ?? []).filter((e) => e.at > cutoff);
    const recent = new Set(log.map((e) => e.email));
    const allowed: string[] = [];
    for (const email of emails) {
      if (log.length >= EMAIL_INVITE_DAILY_CAP) break;
      if (recent.has(email)) continue;
      recent.add(email);
      log.push({ email, at: now });
      allowed.push(email);
    }
    this.emailInviteLog[userId] = log;
    await this.persist();
    return allowed;
  }

  private friendIdsOf(userId: string): Set<string> {
    const ids = new Set<string>();
    for (const key of this.friendships) {
      const [a, b] = key.split(':');
      if (a === userId && b) ids.add(b);
      else if (b === userId && a) ids.add(a);
    }
    return ids;
  }

  /** Friends of `userId`'s friends, mapped to the mutual friend ids they share. */
  async mutualFriendCandidates(userId: string): Promise<Map<string, string[]>> {
    await this.ensureLoaded();
    const adjacency = new Map<string, string[]>();
    for (const key of this.friendships) {
      const [a, b] = key.split(':');
      if (!a || !b) continue;
      adjacency.set(a, [...(adjacency.get(a) ?? []), b]);
      adjacency.set(b, [...(adjacency.get(b) ?? []), a]);
    }
    const mine = adjacency.get(userId) ?? [];
    const out = new Map<string, string[]>();
    for (const friendId of mine) {
      for (const candidate of adjacency.get(friendId) ?? []) {
        if (candidate === userId) continue;
        out.set(candidate, [...(out.get(candidate) ?? []), friendId]);
      }
    }
    return out;
  }

  /** Ids that must never be suggested to `userId`. */
  async suggestionExclusions(userId: string): Promise<Set<string>> {
    await this.ensureLoaded();
    const out = this.friendIdsOf(userId);
    out.add(userId);
    for (const r of this.requests) {
      if (r.status !== 'pending') continue;
      if (r.fromUserId === userId) out.add(r.toUserId);
      else if (r.toUserId === userId) out.add(r.fromUserId);
    }
    for (const id of this.dismissedSuggestions[userId] ?? []) out.add(id);
    return out;
  }

  async dismissSuggestion(userId: string, targetUserId: string): Promise<void> {
    await this.ensureLoaded();
    if (!targetUserId || targetUserId === userId) return;
    const current = (this.dismissedSuggestions[userId] ?? []).filter(
      (id) => id !== targetUserId,
    );
    current.push(targetUserId);
    this.dismissedSuggestions[userId] = current.slice(-MAX_DISMISSED_SUGGESTIONS);
    await this.persist();
  }

  async removeFriend(
    userId: string,
    friendUserId: string,
  ): Promise<{ ok: true } | { ok: false; error: string }> {
    await this.ensureLoaded();
    if (!friendUserId || userId === friendUserId) {
      return { ok: false, error: 'Invalid user' };
    }
    const [a, b] = pairKey(userId, friendUserId);
    const key = `${a}:${b}`;
    if (!this.friendships.has(key)) {
      return { ok: false, error: 'Not friends' };
    }
    this.friendships.delete(key);
    // Drop each person from the other’s owned groups.
    for (const g of this.groups) {
      if (g.ownerUserId === userId) {
        g.memberUserIds = g.memberUserIds.filter((id) => id !== friendUserId);
      } else if (g.ownerUserId === friendUserId) {
        g.memberUserIds = g.memberUserIds.filter((id) => id !== userId);
      }
    }
    for (const invite of this.crewInvites) {
      if (invite.status !== 'pending') continue;
      const pair =
        (invite.fromUserId === userId && invite.toUserId === friendUserId) ||
        (invite.fromUserId === friendUserId && invite.toUserId === userId);
      if (pair) invite.status = 'cancelled';
    }
    // Expire open challenges between the pair.
    for (const c of this.challenges) {
      if (c.status !== 'pending') continue;
      const pair =
        (c.challengerId === userId && c.challengedId === friendUserId) ||
        (c.challengerId === friendUserId && c.challengedId === userId);
      if (pair) {
        c.status = 'expired';
        this.noteExpiredTableInvite(c);
      }
    }
    await this.persist();
    return { ok: true };
  }

  async countFriends(userId: string): Promise<number> {
    await this.ensureLoaded();
    let n = 0;
    for (const key of this.friendships) {
      const [a, b] = key.split(':');
      if (a === userId || b === userId) n += 1;
    }
    return n;
  }

  /**
   * Relationship of `viewerId` toward `targetId` for public profile actions.
   */
  async getRelationship(
    viewerId: string,
    targetId: string,
  ): Promise<{
    relationship: 'self' | 'friends' | 'outgoing' | 'incoming' | 'none';
    incomingRequestId?: string;
    outgoingRequestId?: string;
  }> {
    await this.ensureLoaded();
    if (viewerId === targetId) {
      return { relationship: 'self' };
    }
    if (this.areFriends(viewerId, targetId)) {
      return { relationship: 'friends' };
    }
    const pending = this.requests.find(
      (r) =>
        r.status === 'pending' &&
        ((r.fromUserId === viewerId && r.toUserId === targetId) ||
          (r.fromUserId === targetId && r.toUserId === viewerId)),
    );
    if (pending) {
      if (pending.fromUserId === viewerId) {
        return { relationship: 'outgoing', outgoingRequestId: pending.id };
      }
      return { relationship: 'incoming', incomingRequestId: pending.id };
    }
    return { relationship: 'none' };
  }

  /**
   * Table ids that are heads-up challenges. New rows set `headsUp`. Older rows
   * are recognised when the saved table is a 2-max private game named "A vs B",
   * which is how the challenge action names its table.
   */
  async headsUpTableIds(
    tableIds: string[],
    metas: Map<string, { name: string; maxSeats: number; isPrivate: boolean }>,
  ): Promise<Set<string>> {
    await this.ensureLoaded();
    const want = new Set(tableIds);
    const out = new Set<string>();
    for (const c of this.challenges) {
      if (!c.tableId || !want.has(c.tableId) || c.groupId) continue;
      if (c.kind && c.kind !== 'table') continue;
      if (c.headsUp) {
        out.add(c.tableId);
        continue;
      }
      const meta = metas.get(c.tableId);
      if (meta && meta.isPrivate && meta.maxSeats === 2 && /\svs\s/i.test(meta.name)) {
        out.add(c.tableId);
      }
    }
    return out;
  }

  /** Pending heads-up challenge the viewer already sent to this player. */
  async pendingHeadsUpChallenge(
    fromUserId: string,
    toUserId: string,
    now: number = Date.now(),
  ): Promise<{ id: string; tableId: string } | null> {
    await this.ensureLoaded();
    await this.expireStaleChallenges(now);
    const found = this.challenges.find(
      (c) =>
        c.headsUp === true &&
        c.status === 'pending' &&
        c.challengerId === fromUserId &&
        c.challengedId === toUserId &&
        !!c.tableId,
    );
    return found ? { id: found.id, tableId: found.tableId } : null;
  }

  async listFriends(auth: AuthStore, userId: string): Promise<FriendProfile[]> {
    await this.ensureLoaded();
    const ids = new Set<string>();
    for (const key of this.friendships) {
      const [a, b] = key.split(':');
      if (a === userId) ids.add(b!);
      else if (b === userId) ids.add(a!);
    }
    const out: FriendProfile[] = [];
    for (const id of ids) {
      const p = this.profile(auth, id);
      if (p) out.push(p);
    }
    return out.sort((x, y) => x.name.localeCompare(y.name));
  }

  async listIncomingRequests(
    auth: AuthStore,
    userId: string,
  ): Promise<PendingRequestView[]> {
    await this.ensureLoaded();
    return this.requests
      .filter((r) => r.toUserId === userId && r.status === 'pending')
      .map((r) => {
        const from = this.profile(auth, r.fromUserId);
        if (!from) return null;
        return { id: r.id, from, createdAt: r.createdAt };
      })
      .filter((v): v is PendingRequestView => v !== null)
      .sort((a, b) => b.createdAt - a.createdAt);
  }

  async listOutgoingRequests(
    auth: AuthStore,
    userId: string,
  ): Promise<OutgoingRequestView[]> {
    await this.ensureLoaded();
    return this.requests
      .filter((r) => r.fromUserId === userId && r.status === 'pending')
      .map((r) => {
        const to = this.profile(auth, r.toUserId);
        if (!to) return null;
        return { id: r.id, to, createdAt: r.createdAt };
      })
      .filter((v): v is OutgoingRequestView => v !== null)
      .sort((a, b) => b.createdAt - a.createdAt);
  }

  /**
   * Sender withdraws a pending friend request.
   * Marks status `declined` so it no longer blocks a fresh send.
   */
  async cancelRequest(
    userId: string,
    requestId: string,
  ): Promise<{ ok: true; fromUserId: string; toUserId: string } | { ok: false; error: string }> {
    await this.ensureLoaded();
    const req = this.requests.find((r) => r.id === requestId);
    if (!req || req.fromUserId !== userId || req.status !== 'pending') {
      return { ok: false, error: 'Request not found' };
    }
    const fromUserId = req.fromUserId;
    const toUserId = req.toUserId;
    req.status = 'declined';
    await this.persist();
    return { ok: true, fromUserId, toUserId };
  }

  private challengeKind(c: Challenge): ChallengeKind {
    return (
      c.kind ??
      (c.contestId
        ? 'contest'
        : c.ludoId
          ? 'ludo'
          : c.snakesId
            ? 'snakes'
            : c.memoryId
              ? 'memory'
              : c.courtpieceId
                ? 'courtpiece'
                : 'table')
    );
  }

  private challengeDestinationFields(c: Challenge) {
    return {
      kind: this.challengeKind(c),
      tableId: c.tableId || null,
      contestId: c.contestId ?? null,
      ludoId: c.ludoId ?? null,
      snakesId: c.snakesId ?? null,
      memoryId: c.memoryId ?? null,
      courtpieceId: c.courtpieceId ?? null,
      inviteCode: c.inviteCode,
      createdAt: c.createdAt,
      expiresAt: c.createdAt + CHALLENGE_TTL_MS,
      seat: typeof c.seat === 'number' ? c.seat : null,
      ...(c.groupId ? { groupId: c.groupId } : {}),
      ...(c.groupName ? { groupName: c.groupName } : {}),
    };
  }

  async createChallenge(
    challengerId: string,
    challengedId: string,
    tableId: string,
    inviteCode: string,
    extra?: { groupId?: string; groupName?: string },
  ): Promise<Challenge> {
    await this.ensureLoaded();
    if (!this.areFriends(challengerId, challengedId)) {
      throw new Error('Can only challenge friends');
    }
    const challenge: Challenge = {
      id: nanoid(10),
      challengerId,
      challengedId,
      tableId,
      inviteCode,
      kind: 'table',
      status: 'pending',
      createdAt: Date.now(),
      groupId: extra?.groupId,
      groupName: extra?.groupName,
      headsUp: !extra?.groupId,
    };
    this.challenges.push(challenge);
    await this.persist();
    return challenge;
  }

  /**
   * Notify friends of a private table or contest. Skips non-friends / self.
   * Replaces an existing pending invite to the same target for the same friend.
   */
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
  ): Promise<Challenge[]> {
    await this.ensureLoaded();
    const unique = [...new Set(friendUserIds)].filter((id) => id !== hostUserId);
    const created: Challenge[] = [];
    for (const targetId of unique) {
      if (!this.areFriends(hostUserId, targetId)) continue;

      // Drop older pending invite from this host for the same destination.
      this.challenges = this.challenges.filter((c) => {
        if (c.challengerId !== hostUserId || c.challengedId !== targetId || c.status !== 'pending') {
          return true;
        }
        if (target.kind === 'table') {
          return !(
            c.kind !== 'contest' &&
            c.kind !== 'ludo' &&
            c.kind !== 'snakes' &&
            c.kind !== 'memory' &&
            c.kind !== 'courtpiece' &&
            c.tableId === target.tableId
          );
        }
        if (target.kind === 'contest') {
          return c.contestId !== target.contestId;
        }
        if (target.kind === 'ludo') {
          return c.ludoId !== target.ludoId;
        }
        if (target.kind === 'snakes') {
          return c.snakesId !== target.snakesId;
        }
        if (target.kind === 'memory') {
          return c.memoryId !== target.memoryId;
        }
        return c.courtpieceId !== target.courtpieceId;
      });

      const challenge: Challenge =
        target.kind === 'table'
          ? {
              id: nanoid(10),
              challengerId: hostUserId,
              challengedId: targetId,
              tableId: target.tableId,
              inviteCode: target.inviteCode,
              kind: 'table',
              status: 'pending',
              createdAt: Date.now(),
            }
          : target.kind === 'contest'
            ? {
                id: nanoid(10),
                challengerId: hostUserId,
                challengedId: targetId,
                tableId: '',
                contestId: target.contestId,
                inviteCode: target.inviteCode,
                kind: 'contest',
                status: 'pending',
                createdAt: Date.now(),
              }
            : target.kind === 'ludo'
              ? {
                  id: nanoid(10),
                  challengerId: hostUserId,
                  challengedId: targetId,
                  tableId: '',
                  ludoId: target.ludoId,
                  inviteCode: target.inviteCode,
                  kind: 'ludo',
                  status: 'pending',
                  createdAt: Date.now(),
                }
              : target.kind === 'snakes'
                ? {
                    id: nanoid(10),
                    challengerId: hostUserId,
                    challengedId: targetId,
                    tableId: '',
                    snakesId: target.snakesId,
                    inviteCode: target.inviteCode,
                    kind: 'snakes',
                    status: 'pending',
                    createdAt: Date.now(),
                  }
                : target.kind === 'memory'
                  ? {
                      id: nanoid(10),
                      challengerId: hostUserId,
                      challengedId: targetId,
                      tableId: '',
                      memoryId: target.memoryId,
                      inviteCode: target.inviteCode,
                      kind: 'memory',
                      status: 'pending',
                      createdAt: Date.now(),
                    }
                  : {
                      id: nanoid(10),
                      challengerId: hostUserId,
                      challengedId: targetId,
                      tableId: '',
                      courtpieceId: target.courtpieceId,
                      inviteCode: target.inviteCode,
                      kind: 'courtpiece',
                      status: 'pending',
                      createdAt: Date.now(),
                    };
      this.challenges.push(challenge);
      created.push(challenge);
    }
    if (created.length > 0) await this.persist();
    return created;
  }

  async listPendingChallenges(
    auth: AuthStore,
    userId: string,
  ): Promise<PendingChallengeView[]> {
    await this.ensureLoaded();
    await this.expireStaleChallenges();
    const out: PendingChallengeView[] = [];
    for (const c of this.challenges) {
      if (c.challengedId !== userId || c.status !== 'pending') continue;
      const challenger = this.profile(auth, c.challengerId);
      if (!challenger) continue;
      out.push({
        id: c.id,
        challenger,
        ...this.challengeDestinationFields(c),
      });
    }
    return out.sort((a, b) => b.createdAt - a.createdAt);
  }

  async listOutgoingChallenges(
    auth: AuthStore,
    userId: string,
  ): Promise<OutgoingChallengeView[]> {
    await this.ensureLoaded();
    await this.expireStaleChallenges();
    const out: OutgoingChallengeView[] = [];
    for (const c of this.challenges) {
      if (c.challengerId !== userId || c.status !== 'pending') continue;
      const challenged = this.profile(auth, c.challengedId);
      if (!challenged) continue;
      out.push({
        id: c.id,
        challenged,
        ...this.challengeDestinationFields(c),
      });
    }
    return out.sort((a, b) => b.createdAt - a.createdAt);
  }

  /** Challenger withdraws a pending invite. */
  async cancelChallenge(
    challengeId: string,
    userId: string,
  ): Promise<
    | { ok: true; challengerId: string; challengedId: string; tableId: string }
    | { ok: false; error: string }
  > {
    await this.ensureLoaded();
    await this.expireStaleChallenges();
    const c = this.challenges.find((x) => x.id === challengeId);
    if (!c || c.challengerId !== userId) {
      return { ok: false, error: 'Invite not found' };
    }
    if (c.status !== 'pending') {
      return { ok: false, error: 'Invite is no longer pending' };
    }
    const challengerId = c.challengerId;
    const challengedId = c.challengedId;
    const tableId = c.tableId;
    c.status = 'expired';
    await this.persist();
    return { ok: true, challengerId, challengedId, tableId };
  }

  /** Persist intended seats on pending table invites (backward compatible). */
  async setChallengeSeats(seatsById: Record<string, number>): Promise<void> {
    await this.ensureLoaded();
    let n = 0;
    for (const c of this.challenges) {
      const seat = seatsById[c.id];
      if (typeof seat !== 'number') continue;
      c.seat = seat;
      n += 1;
    }
    if (n > 0) await this.persist();
  }

  async challengeParticipantIds(challengeIds: readonly string[]): Promise<string[]> {
    await this.ensureLoaded();
    const want = new Set(challengeIds);
    const users = new Set<string>();
    for (const c of this.challenges) {
      if (!want.has(c.id)) continue;
      users.add(c.challengerId);
      users.add(c.challengedId);
    }
    return [...users];
  }

  /** Reset the TTL on a still-pending invite the challenger sent. */
  async resendChallenge(
    challengeId: string,
    userId: string,
    now: number = Date.now(),
  ): Promise<
    { ok: true; challengerId: string; challengedId: string } | { ok: false; error: string }
  > {
    await this.ensureLoaded();
    await this.expireStaleChallenges(now);
    const c = this.challenges.find((x) => x.id === challengeId);
    if (!c || c.challengerId !== userId) {
      return { ok: false, error: 'Invite not found' };
    }
    if (c.status !== 'pending') {
      return { ok: false, error: 'Invite is no longer pending' };
    }
    c.createdAt = now;
    await this.persist();
    return { ok: true, challengerId: c.challengerId, challengedId: c.challengedId };
  }

  /** Table invites that expired since the last take (for releasing reserved seats). */
  takeExpiredTableInvites(): { tableId: string; challengedId: string }[] {
    const out = this.expiredTableInvites;
    this.expiredTableInvites = [];
    return out;
  }

  private noteExpiredTableInvite(c: Challenge): void {
    if (!c.tableId) return;
    if (c.kind && c.kind !== 'table') return;
    this.expiredTableInvites.push({ tableId: c.tableId, challengedId: c.challengedId });
  }

  /** Mark pending invites older than {@link CHALLENGE_TTL_MS} as expired. */
  private async expireStaleChallenges(now: number = Date.now()): Promise<number> {
    const cutoff = now - CHALLENGE_TTL_MS;
    let n = 0;
    for (const c of this.challenges) {
      if (c.status !== 'pending') continue;
      if (c.createdAt > cutoff) continue;
      c.status = 'expired';
      this.noteExpiredTableInvite(c);
      n += 1;
    }
    if (n > 0) await this.persist();
    return n;
  }

  async markChallengeJoined(
    challengeId: string,
    userId: string,
  ): Promise<
    | { ok: true; challengerId: string; challengedId: string }
    | { ok: false; error: string }
  > {
    await this.ensureLoaded();
    await this.expireStaleChallenges();
    const c = this.challenges.find((x) => x.id === challengeId);
    if (!c || c.challengedId !== userId) {
      return { ok: false, error: 'Invite not found' };
    }
    if (c.status !== 'pending') {
      return { ok: false, error: 'Invite has expired or is no longer pending' };
    }
    c.status = 'joined';
    await this.persist();
    return { ok: true, challengerId: c.challengerId, challengedId: c.challengedId };
  }

  /** Challenged player declines a pending table/contest invite. */
  async declineChallenge(
    challengeId: string,
    userId: string,
  ): Promise<
    | { ok: true; challengerId: string; challengedId: string; tableId: string }
    | { ok: false; error: string }
  > {
    await this.ensureLoaded();
    await this.expireStaleChallenges();
    const c = this.challenges.find((x) => x.id === challengeId);
    if (!c || c.challengedId !== userId) {
      return { ok: false, error: 'Invite not found' };
    }
    if (c.status !== 'pending') {
      return { ok: false, error: 'Invite is no longer pending' };
    }
    c.status = 'declined';
    await this.persist();
    return {
      ok: true,
      challengerId: c.challengerId,
      challengedId: c.challengedId,
      tableId: c.tableId,
    };
  }

  private pendingCrewInvites(groupId: string): CrewInvite[] {
    return this.crewInvites.filter((invite) => invite.groupId === groupId && invite.status === 'pending');
  }

  private occupiedCrewSlots(group: FriendGroup): number {
    return group.memberUserIds.length + this.pendingCrewInvites(group.id).length;
  }

  private cancelPendingCrewInvites(groupId: string, toUserId?: string): void {
    for (const invite of this.crewInvites) {
      if (invite.groupId !== groupId || invite.status !== 'pending') continue;
      if (toUserId && invite.toUserId !== toUserId) continue;
      invite.status = 'cancelled';
    }
  }

  private groupView(auth: AuthStore, group: FriendGroup, viewerId: string): FriendGroupView {
    const owner = this.profile(auth, group.ownerUserId);
    const others: FriendProfile[] = [];
    for (const id of group.memberUserIds) {
      if (id === group.ownerUserId) continue;
      const p = this.profile(auth, id);
      if (p) others.push(p);
    }
    others.sort((a, b) => a.name.localeCompare(b.name));
    const pendingInvites =
      group.ownerUserId === viewerId
        ? this.pendingCrewInvites(group.id)
            .map((invite) => {
              const to = this.profile(auth, invite.toUserId);
              return to ? { id: invite.id, to, createdAt: invite.createdAt } : null;
            })
            .filter((row): row is CrewPendingInviteView => Boolean(row))
        : undefined;
    return {
      id: group.id,
      name: group.name,
      ownerUserId: group.ownerUserId,
      isOwner: group.ownerUserId === viewerId,
      members: owner ? [owner, ...others] : others,
      createdAt: group.createdAt,
      ...(pendingInvites ? { pendingInvites } : {}),
    };
  }

  async listGroups(auth: AuthStore, userId: string): Promise<FriendGroupView[]> {
    await this.ensureLoaded();
    return this.groups
      .filter((g) => g.ownerUserId === userId || g.memberUserIds.includes(userId))
      .map((g) => this.groupView(auth, g, userId))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  async listIncomingCrewInvites(auth: AuthStore, userId: string): Promise<IncomingCrewInviteView[]> {
    await this.ensureLoaded();
    const views: IncomingCrewInviteView[] = [];
    for (const invite of this.crewInvites) {
      if (invite.toUserId !== userId || invite.status !== 'pending') continue;
      const group = this.groups.find((g) => g.id === invite.groupId);
      if (!group) continue;
      const from = this.profile(auth, invite.fromUserId);
      if (!from) continue;
      views.push({
        id: invite.id,
        groupId: group.id,
        groupName: group.name,
        from,
        createdAt: invite.createdAt,
      });
    }
    return views.sort((a, b) => b.createdAt - a.createdAt);
  }

  private queueCrewInvite(auth: AuthStore, fromUserId: string, group: FriendGroup, toUserId: string): CrewInvite {
    if (toUserId === fromUserId) throw new Error('You are already in this crew');
    if (group.ownerUserId !== fromUserId) throw new Error('Only the owner can invite people to this crew');
    if (group.memberUserIds.includes(toUserId) || group.ownerUserId === toUserId) {
      throw new Error('They are already in this crew');
    }
    if (!this.areFriends(fromUserId, toUserId)) throw new Error('You can only invite friends to a crew');
    if (!auth.getUser(toUserId)) throw new Error('Player not found');
    const existing = this.pendingCrewInvites(group.id).find((invite) => invite.toUserId === toUserId);
    if (existing) throw new Error('Invite already pending');
    if (this.occupiedCrewSlots(group) >= MAX_CREW_FRIENDS) {
      throw new Error('Max 8 friends per crew');
    }
    const invite: CrewInvite = {
      id: nanoid(10),
      groupId: group.id,
      fromUserId,
      toUserId,
      status: 'pending',
      createdAt: Date.now(),
    };
    this.crewInvites.push(invite);
    return invite;
  }

  async createGroup(
    auth: AuthStore,
    ownerUserId: string,
    name: string,
    memberUserIds: string[],
  ): Promise<FriendGroupView> {
    await this.ensureLoaded();
    const trimmed = name.trim().slice(0, 40);
    if (!trimmed) throw new Error('Crew name required');

    const unique = [...new Set(memberUserIds.filter((id) => id !== ownerUserId))];
    if (unique.length > MAX_CREW_FRIENDS) throw new Error('Max 8 friends per crew');
    for (const id of unique) {
      if (!this.areFriends(ownerUserId, id)) {
        throw new Error('All members must be friends');
      }
      if (!auth.getUser(id)) {
        throw new Error('Player not found');
      }
    }

    const group: FriendGroup = {
      id: nanoid(10),
      ownerUserId,
      name: trimmed,
      memberUserIds: [],
      createdAt: Date.now(),
    };
    this.groups.push(group);
    for (const id of unique) {
      this.queueCrewInvite(auth, ownerUserId, group, id);
    }
    await this.persist();
    return this.groupView(auth, group, ownerUserId);
  }

  async inviteToCrew(
    auth: AuthStore,
    fromUserId: string,
    groupId: string,
    toUserId: string,
  ): Promise<{ invite: CrewInvite; group: FriendGroupView }> {
    await this.ensureLoaded();
    const group = this.groups.find((g) => g.id === groupId);
    if (!group) throw new Error('Crew not found');
    const invite = this.queueCrewInvite(auth, fromUserId, group, toUserId);
    await this.persist();
    return { invite, group: this.groupView(auth, group, fromUserId) };
  }

  async respondCrewInvite(
    auth: AuthStore,
    userId: string,
    inviteId: string,
    accept: boolean,
  ): Promise<
    | { ok: true; fromUserId: string; toUserId: string; groupId: string; groupName: string; accepted: boolean }
    | { ok: false; error: string }
  > {
    await this.ensureLoaded();
    const invite = this.crewInvites.find((row) => row.id === inviteId);
    if (!invite || invite.toUserId !== userId || invite.status !== 'pending') {
      return { ok: false, error: 'Invite not found' };
    }
    const group = this.groups.find((g) => g.id === invite.groupId);
    if (!group) {
      invite.status = 'cancelled';
      await this.persist();
      return { ok: false, error: 'Crew not found' };
    }
    if (accept) {
      if (!this.areFriends(invite.fromUserId, userId)) {
        invite.status = 'cancelled';
        await this.persist();
        return { ok: false, error: 'You can only join a crew with friends' };
      }
      if (!group.memberUserIds.includes(userId) && group.ownerUserId !== userId) {
        if (group.memberUserIds.length >= MAX_CREW_FRIENDS) {
          return { ok: false, error: 'This crew is full' };
        }
        group.memberUserIds.push(userId);
      }
      invite.status = 'accepted';
    } else {
      invite.status = 'declined';
    }
    await this.persist();
    return {
      ok: true,
      fromUserId: invite.fromUserId,
      toUserId: invite.toUserId,
      groupId: group.id,
      groupName: group.name,
      accepted: accept,
    };
  }

  async cancelCrewInvite(
    userId: string,
    inviteId: string,
  ): Promise<{ ok: true; fromUserId: string; toUserId: string } | { ok: false; error: string }> {
    await this.ensureLoaded();
    const invite = this.crewInvites.find((row) => row.id === inviteId);
    if (!invite || invite.status !== 'pending') {
      return { ok: false, error: 'Invite not found' };
    }
    const group = this.groups.find((g) => g.id === invite.groupId);
    if (!group || group.ownerUserId !== userId) {
      return { ok: false, error: 'Invite not found' };
    }
    invite.status = 'cancelled';
    await this.persist();
    return { ok: true, fromUserId: invite.fromUserId, toUserId: invite.toUserId };
  }

  async leaveGroup(userId: string, groupId: string): Promise<FriendGroup> {
    await this.ensureLoaded();
    const group = this.groups.find((g) => g.id === groupId);
    if (!group) throw new Error('Crew not found');
    if (group.ownerUserId === userId) throw new Error('The crew owner cannot leave — delete the crew instead');
    if (!group.memberUserIds.includes(userId)) throw new Error('You are not in this crew');
    group.memberUserIds = group.memberUserIds.filter((id) => id !== userId);
    await this.persist();
    return group;
  }

  async updateGroup(
    auth: AuthStore,
    userId: string,
    groupId: string,
    patch: { name?: string; memberUserIds?: string[] },
  ): Promise<FriendGroupView> {
    await this.ensureLoaded();
    const group = this.groups.find((g) => g.id === groupId);
    if (!group) throw new Error('Crew not found');
    if (group.ownerUserId !== userId) throw new Error('Only the owner can edit this crew');

    if (patch.name !== undefined) {
      const trimmed = patch.name.trim().slice(0, 40);
      if (!trimmed) throw new Error('Crew name required');
      group.name = trimmed;
    }
    if (patch.memberUserIds !== undefined) {
      const unique = [...new Set(patch.memberUserIds.filter((id) => id !== userId))];
      const current = new Set(group.memberUserIds);
      for (const id of unique) {
        if (!current.has(id)) {
          throw new Error('Invite friends to join this crew');
        }
      }
      const removed = group.memberUserIds.filter((id) => !unique.includes(id));
      group.memberUserIds = unique;
      for (const id of removed) this.cancelPendingCrewInvites(group.id, id);
    }
    await this.persist();
    return this.groupView(auth, group, userId);
  }

  async deleteGroup(userId: string, groupId: string): Promise<void> {
    await this.ensureLoaded();
    const idx = this.groups.findIndex((g) => g.id === groupId);
    if (idx < 0) throw new Error('Crew not found');
    if (this.groups[idx]!.ownerUserId !== userId) {
      throw new Error('Only the owner can delete this crew');
    }
    this.cancelPendingCrewInvites(groupId);
    this.groups.splice(idx, 1);
    await this.persist();
  }

  getGroup(groupId: string): FriendGroup | undefined {
    return this.groups.find((g) => g.id === groupId);
  }

  /** Ensure loaded then return group (for invite path without reloading). */
  async requireGroup(groupId: string): Promise<FriendGroup> {
    await this.ensureLoaded();
    const group = this.groups.find((g) => g.id === groupId);
    if (!group) throw new Error('Crew not found');
    return group;
  }

  /**
   * Create a pending challenge invite for each invitee on the same table.
   * Host must be the group owner or a member.
   */
  async createGroupGameInvites(
    hostUserId: string,
    group: FriendGroup,
    inviteeIds: string[],
    tableId: string,
    inviteCode: string,
  ): Promise<Challenge[]> {
    await this.ensureLoaded();
    const isInGroup =
      group.ownerUserId === hostUserId || group.memberUserIds.includes(hostUserId);
    if (!isInGroup) throw new Error('You are not in this crew');

    const targets = [...new Set(inviteeIds)].filter((id) => id !== hostUserId);
    if (targets.length === 0) throw new Error('Add friends to this crew before starting a table');

    const created: Challenge[] = [];
    for (const targetId of targets) {
      // Skip stale entries (unfriended / removed) instead of failing the whole group invite.
      if (!this.areFriends(hostUserId, targetId)) continue;
      const inGroup =
        group.ownerUserId === targetId || group.memberUserIds.includes(targetId);
      if (!inGroup) continue;
      const challenge: Challenge = {
        id: nanoid(10),
        challengerId: hostUserId,
        challengedId: targetId,
        tableId,
        inviteCode,
        kind: 'table',
        status: 'pending',
        createdAt: Date.now(),
        groupId: group.id,
        groupName: group.name,
      };
      this.challenges.push(challenge);
      created.push(challenge);
    }
    if (created.length === 0) {
      throw new Error('No friends available to invite — update crew members first');
    }
    await this.persist();
    return created;
  }

  /** Exact case-insensitive username match (not partial). */
  searchUsers(auth: AuthStore, query: string, excludeUserId: string): User[] {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return auth
      .listUsers()
      .filter((user) => {
        if (user.id === excludeUserId) return false;
        const username = user.username.toLowerCase();
        const name = user.name.toLowerCase();
        return username === q || name === q || username.startsWith(q) || name.startsWith(q);
      })
      .slice(0, 12);
  }
}
