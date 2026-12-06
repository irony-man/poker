import { handOpponents, handPayouts, type HandResultPayload, type StreetActionKind } from '@poker/engine';
import type { AnalysisTableRow, AnalysisTablesSummary, MyHandRow } from '@/lib/api';
import { formatMoneyAmount } from '@/lib/currency';
import { parsePlayedHand, type PlayedHandLevel } from '@/features/progress/playedHand';

export type AnalysisFilter = 'all' | 'bots' | 'players';

export type AnalysisHandRow = {
  row: MyHandRow;
  played: PlayedHandLevel;
  result: HandResultPayload;
  vsBots: boolean;
};

function parseResult(raw: unknown): HandResultPayload {
  let value: unknown = raw;
  for (let i = 0; i < 2 && typeof value === 'string'; i += 1) {
    try {
      value = JSON.parse(value) as unknown;
    } catch {
      return {};
    }
  }
  return value && typeof value === 'object' ? (value as HandResultPayload) : {};
}

export function toAnalysisRow(row: MyHandRow, userId: string): AnalysisHandRow {
  const result = parseResult(row.resultJson);
  const vsBots = handOpponents(result, userId, row.source) === 'bots';
  return { row, played: parsePlayedHand(row, userId), result, vsBots };
}

/** A table can straddle two pages when its hands interleave with another table's. */
export function mergeTables(prev: AnalysisTableRow[], next: AnalysisTableRow[]): AnalysisTableRow[] {
  const out = prev.map((t) => ({ ...t, players: [...(t.players ?? [])] }));
  for (const t of next) {
    const existing = out.find((o) => o.tableId === t.tableId);
    if (!existing) {
      out.push({ ...t, players: [...(t.players ?? [])] });
      continue;
    }
    for (const p of t.players ?? []) {
      if (!existing.players.some((x) => x.userId === p.userId)) existing.players.push(p);
    }
    existing.hands += t.hands;
    existing.handsWon += t.handsWon;
    existing.firstAt = Math.min(existing.firstAt, t.firstAt);
    existing.lastAt = Math.max(existing.lastAt, t.lastAt);
    if (t.opponents === 'players') existing.opponents = 'players';
    if (t.coached) existing.coached = true;
  }
  return out;
}

/** Every summary data point for a set of tables, in the shape the server summary uses. */
export function summarizeTables(tables: AnalysisTableRow[]): AnalysisTablesSummary {
  const summary: AnalysisTablesSummary = {
    tables: tables.length,
    hands: 0,
    handsWon: 0,
    analyzedTables: 0,
    vsBots: { tables: 0, hands: 0, handsWon: 0 },
    vsPlayers: { tables: 0, hands: 0, handsWon: 0 },
    opponents: { players: 0, bots: 0 },
    complete: true,
  };
  const playerIds = new Set<string>();
  const botIds = new Set<string>();
  for (const table of tables) {
    summary.hands += table.hands;
    summary.handsWon += table.handsWon;
    if (table.coached) summary.analyzedTables += 1;
    const split = table.opponents === 'bots' ? summary.vsBots : summary.vsPlayers;
    split.tables += 1;
    split.hands += table.hands;
    split.handsWon += table.handsWon;
    for (const p of table.players ?? []) (p.isBot ? botIds : playerIds).add(p.userId);
  }
  summary.opponents = { players: playerIds.size, bots: botIds.size };
  return summary;
}

/** "You vs Ana, Ben & Cat", or the first `max` names plus a count of the rest. */
export function playersHeadingParts(
  names: string[],
  max = 4,
): { text: string; more: number } {
  const shown = names.slice(0, max);
  const more = names.length - shown.length;
  if (more > 0) return { text: `You vs ${shown.join(', ')}`, more };
  if (shown.length <= 1) return { text: `You vs ${shown[0] ?? 'others'}`, more: 0 };
  return { text: `You vs ${shown.slice(0, -1).join(', ')} & ${shown[shown.length - 1]}`, more: 0 };
}

export function playersHeading(names: string[], max = 4): string {
  const { text, more } = playersHeadingParts(names, max);
  return more > 0 ? `${text} +${more} more` : text;
}

export function analysisTableHref(tableId: string, coach = false): string {
  const path = `/analysis/${encodeURIComponent(tableId)}`;
  return coach ? `${path}?coach=1` : path;
}

/** Profile → Analysis: filter by stable id, show username via `as`. */
export function analysisVsHref(opts: { userId?: string; username?: string }): string {
  const vs = opts.userId?.trim() || opts.username?.trim();
  if (!vs) return '/analysis';
  const params = new URLSearchParams({ vs });
  const as = opts.username?.trim();
  if (as && as !== vs) params.set('as', as);
  return `/analysis?${params}`;
}

/**
 * Label for a `?vs=` filter: prefer a name from loaded tables, then the
 * optional `as` query (username from the profile link), never a raw user id.
 */
export function vsDisplayLabel(
  vs: string | undefined,
  players: Array<{ userId: string; name: string }>,
  as?: string,
): string {
  const key = vs?.trim();
  if (!key) return '';
  for (const p of players) {
    if (opponentMatches(p.userId, p.name, key)) return p.name;
  }
  const alias = as?.trim();
  if (alias) return alias;
  // Usernames are [a-zA-Z0-9._]+; ids often include `-` or other chars.
  if (/[^a-zA-Z0-9._]/.test(key)) return 'player';
  return key;
}

export function tableLabel(table: Pick<AnalysisTableRow, 'source' | 'opponents'>): string {
  if (table.source === 'offline') return 'Offline vs bots';
  return table.opponents === 'bots' ? 'Table vs bots' : 'Table with players';
}

export const ACTION_LABEL: Record<StreetActionKind, string> = {
  small_blind: 'posts small blind',
  big_blind: 'posts big blind',
  fold: 'folds',
  check: 'checks',
  call: 'calls',
  bet: 'bets',
  raise: 'raises to',
  allin: 'goes all-in',
};

/** Same actions phrased for "You". */
export const ACTION_LABEL_YOU: Record<StreetActionKind, string> = {
  small_blind: 'post small blind',
  big_blind: 'post big blind',
  fold: 'fold',
  check: 'check',
  call: 'call',
  bet: 'bet',
  raise: 'raise to',
  allin: 'go all-in',
};

export const STREET_LABEL = {
  preflop: 'Preflop',
  flop: 'Flop',
  turn: 'Turn',
  river: 'River',
} as const;

const STREET_ORDER = ['preflop', 'flop', 'turn', 'river'] as const;
export type AnalysisStreetName = (typeof STREET_ORDER)[number];

export const ANALYSIS_PANEL = 'rounded-2xl border border-line bg-panel shadow-elev-sm';

export type ViewerMoney = {
  net: number;
  committed: number;
  awarded: number;
  returned: number;
  won: number;
  /** Chips put into the pot by every seat. */
  pot: number;
};

function asRecord(raw: unknown): Record<string, unknown> | null {
  return raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
}

/** Chips each seat paid, using the same action rules as the engine log. */
export function committedBySeat(result: HandResultPayload): Map<number, number> {
  const committed = new Map<number, number>();
  let currentBet = 0;
  let streetBets = new Map<number, number>();
  const add = (seat: number, paid: number) => {
    const amount = Math.max(0, paid);
    const streetTotal = (streetBets.get(seat) ?? 0) + amount;
    streetBets.set(seat, streetTotal);
    currentBet = Math.max(currentBet, streetTotal);
    if (amount > 0) committed.set(seat, (committed.get(seat) ?? 0) + amount);
  };
  for (const raw of result.actions ?? []) {
    const a = asRecord(raw);
    if (!a) continue;
    if (a.type === 'street') {
      currentBet = 0;
      streetBets = new Map();
      continue;
    }
    if (a.type === 'blinds_posted') {
      if (typeof a.sbSeat === 'number' && typeof a.sb === 'number') add(a.sbSeat, a.sb);
      if (typeof a.bbSeat === 'number' && typeof a.bb === 'number') add(a.bbSeat, a.bb);
      continue;
    }
    if (a.type !== 'action' || typeof a.seat !== 'number') continue;
    const amount = typeof a.amount === 'number' ? a.amount : 0;
    const already = streetBets.get(a.seat) ?? 0;
    const seat = a.seat;
    switch (a.action) {
      case 'fold':
      case 'check':
        add(seat, 0);
        break;
      case 'call':
        add(seat, amount);
        break;
      case 'bet':
      case 'raise':
        add(seat, amount - already);
        break;
      case 'allin':
      case 'all_in':
        add(seat, amount > currentBet ? amount - already : amount);
        break;
      default:
        break;
    }
  }
  return committed;
}

/** Chip change for the viewer. Null when the hand stored no actions. */
export function viewerMoney(result: HandResultPayload, userId: string): ViewerMoney | null {
  if (!result.actions?.length) return null;
  const viewer = (result.players ?? []).find((p) => p?.userId === userId);
  if (!viewer || typeof viewer.seat !== 'number') return null;
  const committedMap = committedBySeat(result);
  const committed = committedMap.get(viewer.seat) ?? 0;
  const payouts = handPayouts(result);
  const mine = payouts.find((p) => p.seat === viewer.seat);
  const awarded = mine?.awarded ?? 0;
  const returned = mine?.returned ?? 0;
  const won = mine?.won ?? 0;
  let pot = 0;
  for (const n of committedMap.values()) pot += n;
  return { net: awarded - committed, committed, awarded, returned, won, pot };
}

export function isShowdown(result: HandResultPayload, userId: string): boolean {
  return (result.players ?? []).some((p) => {
    if (!p || p.userId === userId) return false;
    return Array.isArray(p.holeCards) && p.holeCards.length >= 2;
  });
}

export function hasAllIn(result: HandResultPayload): boolean {
  return (result.actions ?? []).some((raw) => {
    const a = asRecord(raw);
    return a?.type === 'action' && (a.action === 'allin' || a.action === 'all_in');
  });
}

export function endingStreet(result: HandResultPayload): AnalysisStreetName {
  let street: AnalysisStreetName = 'preflop';
  for (const raw of result.actions ?? []) {
    const a = asRecord(raw);
    if (!a || a.type !== 'street' || typeof a.street !== 'string') continue;
    if ((STREET_ORDER as readonly string[]).includes(a.street)) street = a.street as AnalysisStreetName;
  }
  if (street === 'preflop' && Array.isArray(result.community)) {
    const n = result.community.length;
    if (n >= 5) return 'river';
    if (n === 4) return 'turn';
    if (n === 3) return 'flop';
  }
  return street;
}

export function handEnding(result: HandResultPayload, userId: string): { street: AnalysisStreetName; note: string } {
  const street = endingStreet(result);
  const label = STREET_LABEL[street];
  const names = new Map<number, string>();
  let viewerSeat: number | null = null;
  for (const p of result.players ?? []) {
    if (!p || typeof p.seat !== 'number') continue;
    names.set(p.seat, typeof p.name === 'string' && p.name ? p.name : 'Player');
    if (p.userId === userId) viewerSeat = p.seat;
  }
  let viewerFolded = false;
  let lastFolder: number | null = null;
  for (const raw of result.actions ?? []) {
    const a = asRecord(raw);
    if (a?.type === 'action' && a.action === 'fold' && typeof a.seat === 'number') {
      lastFolder = a.seat;
      if (a.seat === viewerSeat) viewerFolded = true;
    }
  }
  if (viewerFolded) return { street, note: `${label} · you folded` };
  if (isShowdown(result, userId)) return { street, note: `${label} · Showdown` };
  if (lastFolder != null && lastFolder !== viewerSeat) {
    return { street, note: `${label} · ${names.get(lastFolder) ?? 'Opponent'} folded` };
  }
  return { street, note: label };
}

export function opponentMatches(userId: string | null | undefined, name: string | null | undefined, vs: string): boolean {
  const q = vs.trim().toLowerCase();
  if (!q) return false;
  const id = (userId ?? '').toLowerCase();
  const label = (name ?? '').toLowerCase();
  return id === q || label === q || (q.length >= 2 && label.includes(q));
}

export function tableHasOpponent(table: AnalysisTableRow, vs: string): boolean {
  return (table.players ?? []).some((p) => opponentMatches(p.userId, p.name, vs));
}

export function handHasOpponent(result: HandResultPayload, vs: string): boolean {
  return (result.players ?? []).some((p) => opponentMatches(p?.userId, p?.name, vs));
}

export function isBotPlayer(userId: string | null | undefined, flagged?: boolean): boolean {
  return flagged === true || (!!userId && userId.startsWith('bot:'));
}

export type NamedOpponent = { userId: string; name: string; isBot: boolean };

export function collectOpponents(hands: AnalysisHandRow[], userId: string): NamedOpponent[] {
  const out: NamedOpponent[] = [];
  for (const hand of hands) {
    for (const p of hand.result.players ?? []) {
      if (!p || p.userId === userId) continue;
      const id = typeof p.userId === 'string' ? p.userId : '';
      const name = typeof p.name === 'string' && p.name ? p.name : 'Player';
      const key = id || name;
      if (out.some((x) => (x.userId || x.name) === key)) continue;
      out.push({ userId: id, name, isBot: isBotPlayer(id) });
    }
  }
  return out;
}

export function sinceDaysAgo(days: number): number {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function formatTableWhen(firstAt: number, lastAt: number): string {
  if (!firstAt) return '';
  const first = new Date(firstAt);
  const last = new Date(lastAt || firstAt);
  if (Number.isNaN(first.getTime())) return '';
  const day = (d: Date) => d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const time = (d: Date) => d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  if (day(first) === day(last)) {
    return time(first) === time(last) ? `${day(first)} · ${time(first)}` : `${day(first)} · ${time(first)}–${time(last)}`;
  }
  return `${day(first)} · ${time(first)} – ${day(last)} · ${time(last)}`;
}

export function actionVerb(action: {
  isViewer: boolean;
  kind: StreetActionKind;
  amount: number;
  streetTotal: number;
}): string {
  const you = action.isViewer;
  switch (action.kind) {
    case 'fold':
      return you ? 'fold' : 'folds';
    case 'check':
      return you ? 'check' : 'checks';
    case 'small_blind':
      return `${you ? 'post' : 'posts'} small blind ${formatMoneyAmount(action.amount)}`;
    case 'big_blind':
      return `${you ? 'post' : 'posts'} big blind ${formatMoneyAmount(action.amount)}`;
    case 'call':
      return `${you ? 'call' : 'calls'} ${formatMoneyAmount(action.amount)}`;
    case 'bet':
      return `${you ? 'bet' : 'bets'} ${formatMoneyAmount(action.amount)}`;
    case 'raise':
      return `${you ? 'raise' : 'raises'} to ${formatMoneyAmount(action.streetTotal)}`;
    case 'allin':
      return `${you ? 'go' : 'goes'} all-in ${formatMoneyAmount(action.amount)}`;
    default:
      return action.kind;
  }
}
