import {
  HAND_CATEGORY_NAMES,
  cardToString,
  categoryOf,
  evaluateBest,
  parseCard,
  type Card,
  type Rank,
  type Suit,
} from '@poker/engine';

const DAY_MS = 24 * 60 * 60 * 1000;
const HAND_SCAN_CAP = 2000;

export { HAND_SCAN_CAP };

export type TableKind = 'public' | 'private' | 'challenge' | 'contest' | 'unknown';

export interface TogetherTableMeta {
  name: string;
  smallBlind: number;
  bigBlind: number;
  maxSeats: number;
  isPrivate: boolean;
}

export interface TogetherHandRow {
  id: string;
  tableId: string;
  handId: string;
  contestId: string | null;
  startedAt: number;
  endedAt: number | null;
  resultJson: string;
}

export interface TogetherHandView {
  id: string;
  handId: string;
  /** 1-based index in the session, oldest hand is 1. */
  number: number;
  startedAt: number;
  viewerNet: number;
  winner: 'you' | 'them' | 'split';
  winnerName: string | null;
  /** Set when the other player folded and did not show cards. */
  foldedName: string | null;
  /** Engine category of the winning shown hand. */
  handName: string | null;
  viewerCards: string[];
  /** Null when the other player's cards stayed hidden. */
  otherCards: string[] | null;
  otherName: string | null;
  board: string[];
}

export interface TableSessionView {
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
  /** Viewer chip net is strictly ahead of the highlighted opponent. */
  winner: 'you' | 'them' | 'tie';
  viewerHandsWon: number;
  opponentHandsWon: number;
  biggestPot: number;
  bestHandName: string | null;
  bestHandOwner: string | null;
  /** Engine rank of {@link bestHandName}. Higher is better. -1 when unknown. */
  bestHandRank: number;
  hands: TogetherHandView[];
}

export interface TogetherSummary {
  tables: number;
  sharedHands: number;
  tablesWonViewer: number;
  tablesWonOther: number;
  handsWonViewer: number;
  viewerNet: number;
}

export interface TogetherStats {
  tables: number;
  tablesLast90Days: number;
  hands: number;
  handsWon: number;
  biggestPot: number;
  biggestPotTableName: string | null;
  bestHandName: string | null;
  bestHandOwner: string | null;
}

export interface TogetherQuery {
  since?: number;
  until?: number;
  winner: 'any' | 'you' | 'them';
  type: 'all' | TableKind;
  sort: 'newest' | 'oldest';
  limit: number;
  before?: number;
  beforeId?: string;
}

export interface TablesTogetherPayload {
  truncated: boolean;
  summary: TogetherSummary;
  stats: TogetherStats;
  matchCount: number;
  matchHands: number;
  tables: TableSessionView[];
  nextBefore: number | null;
  nextBeforeId: string | null;
}

interface SeatFacts {
  seat: number;
  userId: string;
  name: string;
  committed: number;
  awarded: number;
  net: number;
  revealed: boolean;
  cards: string[];
  folded: boolean;
}

function isBot(userId: string): boolean {
  return userId.startsWith('bot:');
}

function parseJson(raw: string): Record<string, unknown> | null {
  try {
    const value = JSON.parse(raw) as unknown;
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function asCardCode(raw: unknown): string | null {
  try {
    if (typeof raw === 'string' && raw.length === 2) return cardToString(parseCard(raw));
    if (!raw || typeof raw !== 'object') return null;
    const rec = raw as { rank?: unknown; suit?: unknown };
    if (typeof rec.rank !== 'number' || typeof rec.suit !== 'string') return null;
    const card: Card = { rank: rec.rank as Rank, suit: rec.suit as Suit };
    return cardToString(parseCard(cardToString(card)));
  } catch {
    return null;
  }
}

function cardList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.map(asCardCode).filter((c): c is string => !!c);
}

function rankedHand(hole: string[], board: string[]): { name: string; rank: number } | null {
  if (hole.length !== 2 || board.length < 3) return null;
  const cards: Card[] = [];
  for (const code of [...hole, ...board]) {
    try {
      cards.push(parseCard(code));
    } catch {
      return null;
    }
  }
  if (cards.length < 5 || cards.length > 7) return null;
  const rank = evaluateBest(cards);
  return { name: HAND_CATEGORY_NAMES[categoryOf(rank)], rank };
}

function committedBySeat(result: Record<string, unknown>): Map<number, number> {
  const committed = new Map<number, number>();
  const add = (seat: number, n: number) => {
    if (!Number.isFinite(n) || n <= 0) return;
    committed.set(seat, (committed.get(seat) ?? 0) + n);
  };
  let streetBet = new Map<number, number>();
  let current = 0;
  const actions = Array.isArray(result.actions) ? result.actions : [];
  for (const raw of actions) {
    if (!raw || typeof raw !== 'object') continue;
    const a = raw as Record<string, unknown>;
    if (a.type === 'street') {
      streetBet = new Map();
      current = 0;
      continue;
    }
    if (a.type === 'blinds_posted') {
      if (typeof a.sbSeat === 'number' && typeof a.sb === 'number') {
        add(a.sbSeat, a.sb);
        streetBet.set(a.sbSeat, (streetBet.get(a.sbSeat) ?? 0) + a.sb);
        current = Math.max(current, streetBet.get(a.sbSeat) ?? 0);
      }
      if (typeof a.bbSeat === 'number' && typeof a.bb === 'number') {
        add(a.bbSeat, a.bb);
        streetBet.set(a.bbSeat, (streetBet.get(a.bbSeat) ?? 0) + a.bb);
        current = Math.max(current, streetBet.get(a.bbSeat) ?? 0);
      }
      continue;
    }
    if (a.type !== 'action' || typeof a.seat !== 'number') continue;
    const amount = typeof a.amount === 'number' ? a.amount : 0;
    const already = streetBet.get(a.seat) ?? 0;
    let paid = 0;
    if (a.action === 'call') paid = amount;
    else if (a.action === 'bet' || a.action === 'raise') paid = Math.max(0, amount - already);
    else if (a.action === 'allin') paid = amount > current ? Math.max(0, amount - already) : amount;
    else if (a.action === 'fold') {
      /* no chips */
    }
    add(a.seat, paid);
    const total = already + Math.max(0, paid);
    streetBet.set(a.seat, total);
    current = Math.max(current, total);
  }
  return committed;
}

function foldedSeats(result: Record<string, unknown>): Set<number> {
  const folded = new Set<number>();
  const actions = Array.isArray(result.actions) ? result.actions : [];
  for (const raw of actions) {
    if (!raw || typeof raw !== 'object') continue;
    const a = raw as Record<string, unknown>;
    if (a.type === 'action' && a.action === 'fold' && typeof a.seat === 'number') {
      folded.add(a.seat);
    }
  }
  return folded;
}

function seatFacts(result: Record<string, unknown>): SeatFacts[] {
  const committed = committedBySeat(result);
  const folded = foldedSeats(result);
  const awarded = new Map<number, number>();
  const winners = Array.isArray(result.winners) ? result.winners : [];
  for (const raw of winners) {
    if (!raw || typeof raw !== 'object') continue;
    const w = raw as { seat?: unknown; amount?: unknown };
    if (typeof w.seat !== 'number' || typeof w.amount !== 'number') continue;
    awarded.set(w.seat, (awarded.get(w.seat) ?? 0) + w.amount);
  }
  const players = Array.isArray(result.players) ? result.players : [];
  const out: SeatFacts[] = [];
  for (const raw of players) {
    if (!raw || typeof raw !== 'object') continue;
    const p = raw as {
      seat?: unknown;
      userId?: unknown;
      name?: unknown;
      revealed?: unknown;
      holeCards?: unknown;
    };
    if (typeof p.seat !== 'number' || typeof p.userId !== 'string' || !p.userId) continue;
    const got = awarded.get(p.seat) ?? 0;
    const put = committed.get(p.seat) ?? 0;
    out.push({
      seat: p.seat,
      userId: p.userId,
      name: typeof p.name === 'string' && p.name ? p.name : 'Player',
      committed: put,
      awarded: got,
      net: got - put,
      revealed: p.revealed === true,
      cards: cardList(p.holeCards),
      folded: folded.has(p.seat),
    });
  }
  return out;
}

function tableKind(
  contest: boolean,
  tableId: string,
  meta: TogetherTableMeta | undefined,
  headsUp: Set<string>,
): TableKind {
  if (contest) return 'contest';
  if (headsUp.has(tableId)) return 'challenge';
  if (
    meta &&
    meta.isPrivate &&
    meta.maxSeats === 2 &&
    /\svs\s/i.test(meta.name)
  ) {
    return 'challenge';
  }
  if (!meta) return 'unknown';
  return meta.isPrivate ? 'private' : 'public';
}

function pickOpponent(
  seats: Map<string, { name: string; hands: number; net: number; bot: boolean }>,
  otherId: string | null,
) {
  if (otherId) {
    const found = seats.get(otherId);
    return found
      ? { userId: otherId, name: found.name, net: found.net }
      : { userId: otherId, name: 'Player', net: 0 };
  }
  const ranked = [...seats.entries()].sort((a, b) => {
    if (a[1].bot !== b[1].bot) return a[1].bot ? 1 : -1;
    if (b[1].hands !== a[1].hands) return b[1].hands - a[1].hands;
    return Math.abs(b[1].net) - Math.abs(a[1].net);
  });
  const top = ranked[0];
  if (!top) return { userId: null as string | null, name: null as string | null, net: null as number | null };
  return { userId: top[0], name: top[1].name, net: top[1].net };
}

export function buildTableSessions(input: {
  viewerId: string;
  /** When set, only hands both players were dealt into. */
  otherId: string | null;
  hands: TogetherHandRow[];
  tables: Map<string, TogetherTableMeta>;
  headsUpTableIds: Set<string>;
}): TableSessionView[] {
  const byTable = new Map<string, TogetherHandRow[]>();
  for (const hand of input.hands) {
    const result = parseJson(hand.resultJson);
    if (!result) continue;
    const seats = seatFacts(result);
    if (!seats.some((s) => s.userId === input.viewerId)) continue;
    if (input.otherId && !seats.some((s) => s.userId === input.otherId)) continue;
    const list = byTable.get(hand.tableId) ?? [];
    list.push(hand);
    byTable.set(hand.tableId, list);
  }

  const sessions: TableSessionView[] = [];
  for (const [tableId, rows] of byTable) {
    const ordered = [...rows].sort((a, b) => a.startedAt - b.startedAt || a.handId.localeCompare(b.handId));
    const meta = input.tables.get(tableId);
    const opponentTotals = new Map<
      string,
      { name: string; hands: number; net: number; wins: number; bot: boolean }
    >();
    let viewerNet = 0;
    let viewerHandsWon = 0;
    let biggestPot = 0;
    let bestRank = -1;
    let bestHandName: string | null = null;
    let bestHandOwner: string | null = null;
    let contest = false;
    const handViews: TogetherHandView[] = [];

    ordered.forEach((row, index) => {
      const result = parseJson(row.resultJson);
      if (!result) return;
      if (row.contestId) contest = true;
      const seats = seatFacts(result);
      const board = cardList(result.community);
      const viewer = seats.find((s) => s.userId === input.viewerId);
      if (!viewer) return;
      const pot = seats.reduce((sum, s) => sum + s.committed, 0);
      if (pot > biggestPot) biggestPot = pot;
      viewerNet += viewer.net;
      const maxNet = Math.max(...seats.map((s) => s.net));
      const leaders = seats.filter((s) => s.net === maxNet);
      const viewerWonHand = leaders.length === 1 && leaders[0]!.userId === input.viewerId && viewer.net > 0;
      if (viewerWonHand) viewerHandsWon += 1;

      for (const seat of seats) {
        if (seat.userId === input.viewerId) continue;
        const prev = opponentTotals.get(seat.userId) ?? {
          name: seat.name,
          hands: 0,
          net: 0,
          wins: 0,
          bot: isBot(seat.userId),
        };
        prev.hands += 1;
        prev.net += seat.net;
        prev.name = seat.name || prev.name;
        if (leaders.length === 1 && leaders[0]!.userId === seat.userId) prev.wins += 1;
        opponentTotals.set(seat.userId, prev);
        if (seat.revealed) {
          const shown = rankedHand(seat.cards, board);
          if (shown && shown.rank > bestRank) {
            bestRank = shown.rank;
            bestHandName = shown.name;
            bestHandOwner = seat.name;
          }
        }
      }
      const viewerShown = rankedHand(viewer.cards, board);
      if (viewerShown && viewerShown.rank > bestRank) {
        bestRank = viewerShown.rank;
        bestHandName = viewerShown.name;
        bestHandOwner = 'you';
      }

      const opponent = input.otherId
        ? seats.find((s) => s.userId === input.otherId)
        : seats
            .filter((s) => s.userId !== input.viewerId)
            .sort((a, b) => Number(isBot(a.userId)) - Number(isBot(b.userId)))[0];
      let winner: TogetherHandView['winner'] = 'split';
      let winnerName: string | null = null;
      if (leaders.length === 1) {
        if (leaders[0]!.userId === input.viewerId) {
          winner = 'you';
          winnerName = 'You';
        } else {
          winner = 'them';
          winnerName = leaders[0]!.name;
        }
      }
      const winnerSeat = leaders.length === 1 ? leaders[0]! : null;
      const winnerVisible =
        winnerSeat &&
        (winnerSeat.userId === input.viewerId || winnerSeat.revealed) &&
        winnerSeat.cards.length === 2;
      const handName = winnerVisible ? rankedHand(winnerSeat.cards, board)?.name ?? null : null;
      const folded =
        opponent && opponent.folded && !opponent.revealed ? opponent.name : null;
      const revealOther = !!opponent && opponent.revealed && opponent.cards.length === 2;
      handViews.push({
        id: row.id,
        handId: row.handId,
        number: index + 1,
        startedAt: row.startedAt,
        viewerNet: viewer.net,
        winner,
        winnerName,
        foldedName: handName ? null : folded,
        handName,
        viewerCards: viewer.cards,
        otherCards: revealOther ? opponent!.cards : null,
        otherName: opponent?.name ?? null,
        board,
      });
    });

    const opponent = pickOpponent(opponentTotals, input.otherId);
    const opponentHandsWon = opponent.userId
      ? (opponentTotals.get(opponent.userId)?.wins ?? 0)
      : 0;
    const opponentNet = opponent.userId ? opponent.net : null;
    let winner: TableSessionView['winner'] = 'tie';
    if (opponentNet == null) {
      winner = viewerNet > 0 ? 'you' : viewerNet < 0 ? 'them' : 'tie';
    } else if (viewerNet > opponentNet) winner = 'you';
    else if (viewerNet < opponentNet) winner = 'them';

    const startedAt = ordered[0]!.startedAt;
    const endedAt = ordered.reduce((max, row) => Math.max(max, row.endedAt ?? row.startedAt), startedAt);
    sessions.push({
      tableId,
      name: meta?.name?.trim() || 'Table',
      smallBlind: meta ? meta.smallBlind : null,
      bigBlind: meta ? meta.bigBlind : null,
      kind: tableKind(contest, tableId, meta, input.headsUpTableIds),
      startedAt,
      endedAt,
      durationMs: Math.max(0, endedAt - startedAt),
      sharedHands: handViews.length,
      viewerNet,
      opponentNet,
      opponentUserId: opponent.userId,
      opponentName: opponent.name,
      winner,
      viewerHandsWon,
      opponentHandsWon,
      biggestPot,
      bestHandName,
      bestHandOwner,
      bestHandRank: bestRank,
      hands: handViews.slice().reverse(),
    });
  }
  return sessions;
}

function inWindow(session: TableSessionView, query: TogetherQuery): boolean {
  if (query.since != null && session.endedAt < query.since) return false;
  if (query.until != null && session.startedAt > query.until) return false;
  return true;
}

function matchesFilters(session: TableSessionView, query: TogetherQuery): boolean {
  if (!inWindow(session, query)) return false;
  if (query.type !== 'all' && session.kind !== query.type) return false;
  if (query.winner === 'you' && session.winner !== 'you') return false;
  if (query.winner === 'them' && session.winner !== 'them') return false;
  return true;
}

function compareNewest(a: TableSessionView, b: TableSessionView): number {
  if (b.endedAt !== a.endedAt) return b.endedAt - a.endedAt;
  return b.tableId < a.tableId ? -1 : b.tableId > a.tableId ? 1 : 0;
}

function afterCursor(session: TableSessionView, query: TogetherQuery, newest: boolean): boolean {
  if (query.before == null) return true;
  const beforeId = query.beforeId ?? '';
  if (newest) {
    if (session.endedAt < query.before) return true;
    if (session.endedAt === query.before && session.tableId < beforeId) return true;
    return false;
  }
  if (session.endedAt > query.before) return true;
  if (session.endedAt === query.before && session.tableId > beforeId) return true;
  return false;
}

export function presentTablesTogether(
  sessions: TableSessionView[],
  query: TogetherQuery,
  now: number,
  truncated: boolean,
): TablesTogetherPayload {
  const summary: TogetherSummary = {
    tables: sessions.length,
    sharedHands: 0,
    tablesWonViewer: 0,
    tablesWonOther: 0,
    handsWonViewer: 0,
    viewerNet: 0,
  };
  const stats: TogetherStats = {
    tables: sessions.length,
    tablesLast90Days: 0,
    hands: 0,
    handsWon: 0,
    biggestPot: 0,
    biggestPotTableName: null,
    bestHandName: null,
    bestHandOwner: null,
  };
  let bestRank = -1;
  const cutoff = now - 90 * DAY_MS;
  for (const session of sessions) {
    summary.sharedHands += session.sharedHands;
    summary.handsWonViewer += session.viewerHandsWon;
    summary.viewerNet += session.viewerNet;
    if (session.winner === 'you') summary.tablesWonViewer += 1;
    if (session.winner === 'them') summary.tablesWonOther += 1;
    stats.hands += session.sharedHands;
    stats.handsWon += session.viewerHandsWon;
    if (session.endedAt >= cutoff) stats.tablesLast90Days += 1;
    if (session.biggestPot > stats.biggestPot) {
      stats.biggestPot = session.biggestPot;
      stats.biggestPotTableName = session.name;
    }
    if (session.bestHandName && session.bestHandRank > bestRank) {
      bestRank = session.bestHandRank;
      stats.bestHandName = session.bestHandName;
      stats.bestHandOwner = session.bestHandOwner;
    }
  }

  const newest = query.sort !== 'oldest';
  const filtered = sessions
    .filter((session) => matchesFilters(session, query))
    .sort(newest ? compareNewest : (a, b) => -compareNewest(a, b));
  const page = filtered.filter((session) => afterCursor(session, query, newest)).slice(0, query.limit);
  const last = page[page.length - 1];
  const more = filtered.filter((session) => afterCursor(session, query, newest)).length > page.length;
  return {
    truncated,
    summary,
    stats,
    matchCount: filtered.length,
    matchHands: filtered.reduce((sum, session) => sum + session.sharedHands, 0),
    tables: page,
    nextBefore: more && last ? last.endedAt : null,
    nextBeforeId: more && last ? last.tableId : null,
  };
}

function toMs(value: Date | number | string | null | undefined): number | null {
  if (value == null) return null;
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const parsed = new Date(value).getTime();
  return Number.isFinite(parsed) ? parsed : null;
}

export function toTogetherHand(row: {
  id: string;
  tableId: string;
  handId: string;
  contestId?: string | null;
  startedAt: Date | number | string;
  endedAt?: Date | number | string | null;
  resultJson: string;
}): TogetherHandRow | null {
  const startedAt = toMs(row.startedAt);
  if (startedAt == null) return null;
  return {
    id: row.id,
    tableId: row.tableId,
    handId: row.handId,
    contestId: row.contestId ?? null,
    startedAt,
    endedAt: toMs(row.endedAt ?? null),
    resultJson: row.resultJson,
  };
}

export function parseTogetherQuery(query: Record<string, unknown>): TogetherQuery {
  const num = (raw: unknown): number | undefined => {
    if (typeof raw !== 'string' || raw === '') return undefined;
    const n = Number(raw);
    return Number.isFinite(n) ? n : undefined;
  };
  const type = query.type;
  const winner = query.winner;
  const sort = query.sort;
  const limitRaw = num(query.limit);
  return {
    since: num(query.since),
    until: num(query.until),
    winner: winner === 'you' || winner === 'them' ? winner : 'any',
    type:
      type === 'public' || type === 'private' || type === 'challenge' || type === 'contest'
        ? type
        : 'all',
    sort: sort === 'oldest' ? 'oldest' : 'newest',
    limit: Math.min(20, Math.max(1, Math.floor(limitRaw ?? 4))),
    before: num(query.before),
    beforeId: typeof query.beforeId === 'string' && query.beforeId ? query.beforeId : undefined,
  };
}
