import type { PlayerRating } from '@poker/protocol';
import { coerceMoney } from '@/lib/currency';
import { apiBase, apiFetch, parseError, sessionHeaders } from './client';
import type { MyHandRow } from './history';

export type PublicProfileRelationship =
  | 'self'
  | 'friends'
  | 'outgoing'
  | 'incoming'
  | 'none';

export interface PublicProfile {
  id: string;
  username: string;
  name: string;
  avatarId: number;
  avatarUrl: string | null;
  createdAt: number;
  handsPlayed: number;
  city?: string | null;
  bio?: string | null;
  tableNickname?: string | null;
  equippedBadgeId?: string | null;
  friendCount: number;
  chipBalance: number;
  whuffieBalance: number;
  rating?: PlayerRating;
  weeklyRank?: number | null;
  relationship?: PublicProfileRelationship;
  incomingRequestId?: string;
  outgoingRequestId?: string;
  online?: boolean;
  playing?: { tableId: string; name: string; isPrivate: boolean } | null;
  outgoingChallengeId?: string;
  outgoingChallengeTableId?: string;
}

function normalizePublicProfile(data: PublicProfile): PublicProfile {
  return {
    ...data,
    chipBalance: coerceMoney(data.chipBalance),
    whuffieBalance: coerceMoney(data.whuffieBalance),
    handsPlayed:
      typeof data.handsPlayed === 'number' && Number.isFinite(data.handsPlayed)
        ? Math.max(0, Math.floor(data.handsPlayed))
        : 0,
    friendCount:
      typeof data.friendCount === 'number' && Number.isFinite(data.friendCount)
        ? Math.max(0, Math.floor(data.friendCount))
        : 0,
    weeklyRank:
      typeof data.weeklyRank === 'number' && Number.isFinite(data.weeklyRank)
        ? Math.max(1, Math.floor(data.weeklyRank))
        : null,
    avatarId:
      typeof data.avatarId === 'number' && Number.isFinite(data.avatarId)
        ? Math.max(0, Math.floor(data.avatarId))
        : 0,
    avatarUrl: typeof data.avatarUrl === 'string' ? data.avatarUrl : null,
    relationship: data.relationship,
    incomingRequestId:
      typeof data.incomingRequestId === 'string' ? data.incomingRequestId : undefined,
    outgoingRequestId:
      typeof data.outgoingRequestId === 'string' ? data.outgoingRequestId : undefined,
    online: data.online === true,
    playing:
      data.playing && typeof data.playing.tableId === 'string' && typeof data.playing.name === 'string'
        ? {
            tableId: data.playing.tableId,
            name: data.playing.name,
            isPrivate: data.playing.isPrivate !== false,
          }
        : null,
    outgoingChallengeId:
      typeof data.outgoingChallengeId === 'string' ? data.outgoingChallengeId : undefined,
    outgoingChallengeTableId:
      typeof data.outgoingChallengeTableId === 'string' ? data.outgoingChallengeTableId : undefined,
  };
}

/** Public profile for `/u/[username]` (auth optional — adds relationship when signed in). */
export async function fetchPublicProfile(
  username: string,
  sessionToken?: string | null,
): Promise<PublicProfile> {
  const res = await apiFetch(`${apiBase()}/api/users/${encodeURIComponent(username)}`, {
    headers: sessionHeaders(sessionToken),
    silent: true,
  });
  if (res.status === 404) throw new Error('User not found');
  if (!res.ok) throw new Error(await parseError(res, 'Could not load profile'));
  return normalizePublicProfile((await res.json()) as PublicProfile);
}

/** Hands both the viewer and this user played (session required). */
export async function fetchHandsTogether(
  username: string,
  sessionToken: string,
  limit = 50,
): Promise<{ hands: MyHandRow[] }> {
  const n = Math.max(1, Math.min(200, Math.floor(limit)));
  const res = await apiFetch(
    `${apiBase()}/api/users/${encodeURIComponent(username)}/hands-together?limit=${n}`,
    { headers: sessionHeaders(sessionToken) },
  );
  if (res.status === 404) throw new Error('User not found');
  if (!res.ok) throw new Error(await parseError(res, 'Could not load shared hands'));
  return res.json() as Promise<{ hands: MyHandRow[] }>;
}

export type TableKind = 'public' | 'private' | 'challenge' | 'contest' | 'unknown';

export interface TogetherHand {
  id: string;
  handId: string;
  number: number;
  startedAt: number;
  viewerNet: number;
  winner: 'you' | 'them' | 'split';
  winnerName: string | null;
  foldedName: string | null;
  handName: string | null;
  viewerCards: string[];
  otherCards: string[] | null;
  otherName: string | null;
  board: string[];
}

export interface TableSession {
  tableId: string;
  name: string;
  smallBlind: number | null;
  bigBlind: number | null;
  kind: TableKind;
  startedAt: number;
  endedAt: number;
  durationMs: number;
  sharedHands: number;
  viewerNet: number;
  opponentNet: number | null;
  opponentUserId: string | null;
  opponentName: string | null;
  winner: 'you' | 'them' | 'tie';
  viewerHandsWon: number;
  opponentHandsWon: number;
  biggestPot: number;
  bestHandName: string | null;
  bestHandOwner: string | null;
  hands: TogetherHand[];
}

export interface TablesTogetherPayload {
  truncated: boolean;
  summary: {
    tables: number;
    sharedHands: number;
    tablesWonViewer: number;
    tablesWonOther: number;
    handsWonViewer: number;
    viewerNet: number;
  };
  stats: {
    tables: number;
    tablesLast90Days: number;
    hands: number;
    handsWon: number;
    biggestPot: number;
    biggestPotTableName: string | null;
    bestHandName: string | null;
    bestHandOwner: string | null;
  };
  matchCount: number;
  matchHands: number;
  tables: TableSession[];
  nextBefore: number | null;
  nextBeforeId: string | null;
}

export interface TablesTogetherQuery {
  since?: number;
  until?: number;
  winner?: 'any' | 'you' | 'them';
  type?: 'all' | TableKind;
  sort?: 'newest' | 'oldest';
  limit?: number;
  before?: number;
  beforeId?: string;
}

function togetherQueryString(query: TablesTogetherQuery = {}): string {
  const params = new URLSearchParams();
  if (query.since != null) params.set('since', String(query.since));
  if (query.until != null) params.set('until', String(query.until));
  if (query.winner && query.winner !== 'any') params.set('winner', query.winner);
  if (query.type && query.type !== 'all') params.set('type', query.type);
  if (query.sort && query.sort !== 'newest') params.set('sort', query.sort);
  params.set('limit', String(query.limit ?? 4));
  if (query.before != null) params.set('before', String(query.before));
  if (query.beforeId) params.set('beforeId', query.beforeId);
  return params.toString();
}

export async function fetchTablesTogether(
  username: string,
  sessionToken: string,
  query: TablesTogetherQuery = {},
  options?: { silent?: boolean },
): Promise<TablesTogetherPayload> {
  const qs = togetherQueryString(query);
  const res = await apiFetch(
    `${apiBase()}/api/users/${encodeURIComponent(username)}/tables-together?${qs}`,
    { headers: sessionHeaders(sessionToken), silent: options?.silent },
  );
  if (res.status === 404) throw new Error('User not found');
  if (!res.ok) throw new Error(await parseError(res, 'Could not load tables together'));
  return res.json() as Promise<TablesTogetherPayload>;
}

export async function fetchPublicTrophies(username: string, sessionToken?: string | null) {
  const res = await apiFetch(`${apiBase()}/api/users/${encodeURIComponent(username)}/trophies`, {
    headers: sessionHeaders(sessionToken),
    silent: true,
  });
  if (res.status === 404) throw new Error('User not found');
  if (!res.ok) throw new Error(await parseError(res, 'Could not load trophies'));
  return res.json() as Promise<{ trophies: import('@poker/protocol').TrophyShelfItem[] }>;
}

export interface PublicFriend {
  userId: string;
  username: string;
  name: string;
  avatarId: number;
  avatarUrl: string | null;
  online: boolean | null;
  playing: { tableId: string | null; name: string | null; isPrivate: boolean } | null;
}

/** Friends visible on this public profile. Hidden and blocked profiles are omitted. */
export async function fetchPublicUserFriends(
  username: string,
  sessionToken?: string | null,
): Promise<{ friends: PublicFriend[] }> {
  const res = await apiFetch(`${apiBase()}/api/users/${encodeURIComponent(username)}/friends`, {
    headers: sessionHeaders(sessionToken),
    silent: true,
  });
  if (res.status === 404) throw new Error('User not found');
  if (!res.ok) throw new Error(await parseError(res, 'Could not load friends'));
  const data = (await res.json()) as { friends?: PublicFriend[] };
  return { friends: Array.isArray(data.friends) ? data.friends : [] };
}

/** Tables this public profile has played. Hole cards stay hidden for other viewers. */
export async function fetchPublicUserTables(
  username: string,
  sessionToken?: string | null,
  query: TablesTogetherQuery = {},
  options?: { silent?: boolean },
): Promise<TablesTogetherPayload> {
  const qs = togetherQueryString(query);
  const res = await apiFetch(
    `${apiBase()}/api/users/${encodeURIComponent(username)}/tables?${qs}`,
    { headers: sessionHeaders(sessionToken), silent: options?.silent },
  );
  if (res.status === 404) throw new Error('User not found');
  if (!res.ok) throw new Error(await parseError(res, 'Could not load tables'));
  return res.json() as Promise<TablesTogetherPayload>;
}

export async function fetchMyTables(
  sessionToken: string,
  query: TablesTogetherQuery = {},
  options?: { silent?: boolean },
): Promise<TablesTogetherPayload> {
  const qs = togetherQueryString(query);
  const res = await apiFetch(`${apiBase()}/api/me/tables?${qs}`, {
    headers: sessionHeaders(sessionToken),
    silent: options?.silent,
  });
  if (!res.ok) throw new Error(await parseError(res, 'Could not load your tables'));
  return res.json() as Promise<TablesTogetherPayload>;
}
