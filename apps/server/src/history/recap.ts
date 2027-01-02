import { handOpponents, handPayouts, type HandResultPayload } from '@poker/engine';
import {
  RecapYearPayloadSchema,
  type RecapOpponentSplit,
  type RecapYearPayload,
} from '@poker/protocol';
import { HAND_SCAN_CAP } from './tables-together.js';
import {
  buildTableSessions,
  toTogetherHand,
  type TogetherHandRow,
  type TogetherTableMeta,
} from './tables-together.js';

export { HAND_SCAN_CAP };

export type RecapIdentity = {
  username: string;
  name: string;
  avatarId: number;
  avatarUrl: string | null;
};

/** Overlay live profile fields onto a stored Recap payload. */
export function withRecapIdentity(
  payload: RecapYearPayload,
  identity: RecapIdentity,
): RecapYearPayload {
  return {
    ...payload,
    username: identity.username,
    name: identity.name,
    avatarId: identity.avatarId,
    avatarUrl: identity.avatarUrl,
  };
}

/** Parse a stored jsonb payload; null when invalid. */
export function parseStoredRecapPayload(raw: unknown): RecapYearPayload | null {
  const parsed = RecapYearPayloadSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

function emptySplit(): RecapOpponentSplit {
  return { tables: 0, hands: 0, handsWon: 0 };
}

function parseResult(raw: string): HandResultPayload | null {
  try {
    const value = JSON.parse(raw) as unknown;
    return value && typeof value === 'object' ? (value as HandResultPayload) : null;
  } catch {
    return null;
  }
}

function viewerWonHand(result: HandResultPayload, userId: string): boolean {
  const seat = result.players?.find((p) => p?.userId === userId)?.seat;
  if (typeof seat !== 'number') return false;
  return handPayouts(result).some((p) => p.seat === seat && p.won > 0);
}

function isBot(userId: string): boolean {
  return userId.startsWith('bot:');
}

/** Pure year-in-review aggregation from already-loaded hands. */
export function buildRecapYear(input: {
  year: number;
  viewerId: string;
  identity: RecapIdentity;
  hands: TogetherHandRow[];
  tables: Map<string, TogetherTableMeta>;
  truncated: boolean;
}): RecapYearPayload {
  const sessions = buildTableSessions({
    viewerId: input.viewerId,
    otherId: null,
    hands: input.hands,
    tables: input.tables,
    headsUpTableIds: new Set(),
  });

  let hands = 0;
  let handsWon = 0;
  let netChips = 0;
  let biggestPot = 0;
  let biggestPotTableName: string | null = null;
  let bestHandName: string | null = null;
  let bestHandRank = -1;

  const vsBots = emptySplit();
  const vsPlayers = emptySplit();
  const botTables = new Set<string>();
  const playerTables = new Set<string>();
  const monthCounts = new Map<number, number>();
  const rivalCounts = new Map<string, { name: string; hands: number }>();

  for (const session of sessions) {
    hands += session.sharedHands;
    handsWon += session.viewerHandsWon;
    netChips += session.viewerNet;
    if (session.biggestPot > biggestPot) {
      biggestPot = session.biggestPot;
      biggestPotTableName = session.name;
    }
    if (session.bestHandOwner === 'you' && session.bestHandRank > bestHandRank) {
      bestHandRank = session.bestHandRank;
      bestHandName = session.bestHandName;
    }
  }

  for (const hand of input.hands) {
    const result = parseResult(hand.resultJson);
    if (!result) continue;
    if (!result.players?.some((p) => p?.userId === input.viewerId)) continue;

    const month = new Date(hand.startedAt).getUTCMonth() + 1;
    monthCounts.set(month, (monthCounts.get(month) ?? 0) + 1);

    const kind = handOpponents(result, input.viewerId);
    const won = viewerWonHand(result, input.viewerId);
    if (kind === 'bots') {
      vsBots.hands += 1;
      if (won) vsBots.handsWon += 1;
      botTables.add(hand.tableId);
    } else {
      vsPlayers.hands += 1;
      if (won) vsPlayers.handsWon += 1;
      playerTables.add(hand.tableId);
    }

    for (const p of result.players ?? []) {
      const id = p?.userId;
      if (!id || id === input.viewerId || isBot(id)) continue;
      const name =
        typeof p.name === 'string' && p.name.trim() ? p.name.trim() : 'Player';
      const prev = rivalCounts.get(id) ?? { name, hands: 0 };
      prev.hands += 1;
      prev.name = name;
      rivalCounts.set(id, prev);
    }
  }

  vsBots.tables = botTables.size;
  vsPlayers.tables = playerTables.size;

  let rival: RecapYearPayload['rival'] = null;
  for (const entry of rivalCounts.values()) {
    if (!rival || entry.hands > rival.hands) rival = { name: entry.name, hands: entry.hands };
  }

  let busiestMonth: RecapYearPayload['busiestMonth'] = null;
  for (const [month, count] of monthCounts) {
    if (!busiestMonth || count > busiestMonth.hands) {
      busiestMonth = { month, hands: count };
    }
  }

  return {
    year: input.year,
    username: input.identity.username,
    name: input.identity.name,
    avatarId: input.identity.avatarId,
    avatarUrl: input.identity.avatarUrl,
    hands,
    tables: sessions.length,
    handsWon,
    winRate: hands > 0 ? handsWon / hands : 0,
    netChips,
    biggestPot,
    biggestPotTableName,
    bestHandName,
    vsBots,
    vsPlayers,
    rival,
    busiestMonth,
    complete: !input.truncated,
    trophyCount: sessions.filter((session) => session.winner === 'you').length > 0 ? Math.min(3, sessions.filter((session) => session.bestHandOwner === 'you').length) : 0,
    favouriteTable: sessions.slice().sort((a, b) => b.sharedHands - a.sharedHands)[0]?.name ?? null,
    title: bestHandName?.toLowerCase().includes('flush') ? 'The River King' : handsWon / Math.max(hands, 1) >= 0.4 ? 'Table Captain' : 'Regular',
  };
}

export function togetherHandsFromRows(
  rows: Array<{
    id: string;
    tableId: string;
    handId: string;
    contestId?: string | null;
    startedAt: Date | number | string;
    endedAt?: Date | number | string | null;
    resultJson: string;
  }>,
): TogetherHandRow[] {
  return rows.flatMap((row) => {
    const hand = toTogetherHand(row);
    return hand ? [hand] : [];
  });
}
