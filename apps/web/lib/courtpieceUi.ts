/**
 * Pure UI helpers for the Court Piece table (no React).
 * Reuses the existing engine/server protocol: team 0 = seats 0+2 ("Gold"), team 1 = seats 1+3 ("Teal").
 */
import type {
  CourtpieceBotDifficulty,
  CourtpieceMatchLength,
  CourtpieceRulesVariant,
  CourtpieceSuit,
} from '@poker/protocol';

export type CpTeam = 0 | 1;
export type SeatPosition = 'bottom' | 'left' | 'top' | 'right';

export const CP_SUITS: CourtpieceSuit[] = ['s', 'h', 'd', 'c'];

export const SUIT_SYMBOL: Record<CourtpieceSuit, string> = { s: '♠', h: '♥', d: '♦', c: '♣' };
export const SUIT_NAME: Record<CourtpieceSuit, string> = {
  s: 'Spades',
  h: 'Hearts',
  d: 'Diamonds',
  c: 'Clubs',
};

export function isRedSuit(suit: string): boolean {
  return suit === 'h' || suit === 'd';
}

export const TEAM_NAME: Record<CpTeam, string> = { 0: 'Gold', 1: 'Teal' };

export function teamOfSeat(seat: number): CpTeam {
  return (seat % 2) as CpTeam;
}

/** Every variant the server knows (older tables may still run Classic / Hokm). */
export const RULES_VARIANTS: CourtpieceRulesVariant[] = ['single_sir', 'double_sir', 'classic', 'classic_full', 'hokm'];
/** What the hub offers when hosting (design: Single Sir / Double Sir). */
export const HOST_VARIANTS: CourtpieceRulesVariant[] = ['single_sir', 'double_sir'];

export const VARIANT_META: Record<
  CourtpieceRulesVariant,
  { label: string; short: string; blurb: string; badge?: string }
> = {
  single_sir: {
    label: 'Single Sir',
    short: 'Single Sir',
    blurb: "Tricks count as soon as they're won. Court = first 7 tricks in a row.",
  },
  double_sir: {
    label: 'Double Sir',
    short: 'Double Sir',
    blurb: 'Tricks pile up in the middle until one player wins 2 in a row. Court = all 13.',
    badge: 'Most played',
  },
  classic: {
    label: 'Classic',
    short: 'Classic',
    blurb: 'Full 13-card deal, the player left of the dealer calls trump. Most tricks wins the deal.',
  },
  classic_full: {
    label: 'Classic Full',
    short: 'Classic Full',
    blurb: 'Classic plus bonus deals: a court (all 13 tricks) or holding the losers under 4 counts double.',
  },
  hokm: {
    label: 'Hokm',
    short: 'Hokm',
    blurb: 'The hakem sees 5 cards and calls trump, then everyone gets 13. Hakem keeps the deal until they lose.',
  },
};

export function variantLabel(v: string | null | undefined): string {
  if (v && v in VARIANT_META) return VARIANT_META[v as CourtpieceRulesVariant].label;
  return 'Classic';
}

export function isSirVariant(v: string | null | undefined): boolean {
  return v === 'single_sir' || v === 'double_sir';
}

export const MATCH_LENGTHS: CourtpieceMatchLength[] = ['best_of_5', 'best_of_7', 'best_of_9', 'first_to_court'];
export const MATCH_LENGTH_LABEL: Record<CourtpieceMatchLength, string> = {
  best_of_5: 'Best of 5 deals',
  best_of_7: 'Best of 7 deals',
  best_of_9: 'Best of 9 deals',
  first_to_court: 'First to a court',
};
export const MATCH_LENGTH_SHORT: Record<CourtpieceMatchLength, string> = {
  best_of_5: 'Best of 5',
  best_of_7: 'Best of 7',
  best_of_9: 'Best of 9',
  first_to_court: 'First to a court',
};

/** "best of 7" / "first to a court" / "first to 7 deals" (older tables). */
export function matchLengthText(ml: CourtpieceMatchLength | null | undefined, handsToWin: number): string {
  if (ml === 'first_to_court') return 'first to a court';
  if (ml) return MATCH_LENGTH_SHORT[ml].toLowerCase();
  return `first to ${handsToWin} deals`;
}

export const STAKE_OPTIONS = [100, 250, 500, 1000] as const;
export const TURN_OPTIONS = [15, 30, 45, 0] as const;
export const BOT_DIFFICULTIES: CourtpieceBotDifficulty[] = ['easy', 'medium', 'hard'];
export const DIFFICULTY_LABEL: Record<CourtpieceBotDifficulty, string> = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
};

export function formatChips(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}

export function signedChips(n: number): string {
  if (n === 0) return '0';
  return `${n > 0 ? '+' : '−'}${formatChips(Math.abs(n))}`;
}

export function turnLabel(seconds: number): string {
  return seconds <= 0 ? 'Off' : `${seconds}s`;
}

export function turnTimeText(turnTimeMs: number | null | undefined): string {
  const sec = Math.round((turnTimeMs ?? 0) / 1000);
  return sec <= 0 ? 'No timer' : `${sec}s turns`;
}

/** "Double Sir · best of 7 · 250 chips a deal · 30s turns" */
export function rulesSummary(opts: {
  variant: CourtpieceRulesVariant;
  matchLength: CourtpieceMatchLength | null;
  handsToWin?: number;
  stake: number;
  turnSeconds: number;
}): string {
  const parts = [variantLabel(opts.variant), matchLengthText(opts.matchLength, opts.handsToWin ?? 7)];
  parts.push(opts.stake > 0 ? `${formatChips(opts.stake)} chips a deal` : 'no chips');
  parts.push(opts.turnSeconds > 0 ? `${opts.turnSeconds}s turns` : 'no timer');
  return parts.join(' · ');
}

/** How a deal is won, for rules panes and headers. */
export function dealGoalText(v: string | null | undefined): string {
  if (v === 'single_sir') return 'First to 7 tricks';
  if (v === 'double_sir') return 'First to 7 collected tricks';
  return 'Most of 13 tricks';
}

export function courtText(v: string | null | undefined): string {
  if (v === 'single_sir') return 'Court = the first 7 tricks in a row (7–0).';
  if (v === 'double_sir') return 'Court = all 13 tricks (13–0).';
  return 'Court = all 13 tricks.';
}

const SUIT_ORDER: Record<string, number> = { s: 0, h: 1, d: 2, c: 3 };
const RANK_ORDER: Record<string, number> = {
  A: 14,
  K: 13,
  Q: 12,
  J: 11,
  T: 10,
  '9': 9,
  '8': 8,
  '7': 7,
  '6': 6,
  '5': 5,
  '4': 4,
  '3': 3,
  '2': 2,
};

export const RANKS_HIGH_TO_LOW = ['A', 'K', 'Q', 'J', 'T', '9', '8', '7', '6', '5', '4', '3', '2'];

export function cardRank(code: string): string {
  return (code[0] ?? '').toUpperCase();
}

export function cardSuit(code: string): CourtpieceSuit {
  return (code[1] ?? 's').toLowerCase() as CourtpieceSuit;
}

export function rankLabel(rank: string): string {
  return rank === 'T' ? '10' : rank;
}

/** Suit (♠♥♦♣) then high-to-low rank. */
export function sortHandCodes(codes: string[]): string[] {
  return [...codes].sort((a, b) => {
    const sa = SUIT_ORDER[cardSuit(a)] ?? 9;
    const sb = SUIT_ORDER[cardSuit(b)] ?? 9;
    if (sa !== sb) return sa - sb;
    return (RANK_ORDER[cardRank(b)] ?? 0) - (RANK_ORDER[cardRank(a)] ?? 0);
  });
}

export function countBySuit(codes: string[]): Record<CourtpieceSuit, number> {
  const out: Record<CourtpieceSuit, number> = { s: 0, h: 0, d: 0, c: 0 };
  for (const c of codes) out[cardSuit(c)] += 1;
  return out;
}

/**
 * Where an absolute seat sits on screen relative to the viewer.
 * The viewer (or seat 0 when spectating) is always at the bottom; partner opposite.
 * Seats go clockwise: bottom → left → top → right.
 */
export function seatPosition(seat: number, viewerSeat: number | null): SeatPosition {
  const base = viewerSeat ?? 0;
  const rel = (((seat - base) % 4) + 4) % 4;
  return (['bottom', 'left', 'top', 'right'] as const)[rel]!;
}

/** Tricks per team from per-seat counts. */
export function teamTricks(seats: { team: CpTeam; tricksThisHand: number }[]): [number, number] {
  const t: [number, number] = [0, 0];
  for (const s of seats) t[s.team] += s.tricksThisHand;
  return t;
}

export const TRICKS_TO_WIN_DEAL = 7;
export const TRICKS_PER_DEAL = 13;

/** A court is a 13–0 sweep of a deal. */
export function isCourt(tricks: [number, number] | null | undefined): boolean {
  if (!tricks) return false;
  return (tricks[0] === TRICKS_PER_DEAL && tricks[1] === 0) || (tricks[1] === TRICKS_PER_DEAL && tricks[0] === 0);
}

/** 1-based trick number currently in play (0 before any card). */
export function currentTrickNumber(tricks: [number, number], phase: string, pile = 0): number {
  const done = tricks[0] + tricks[1] + pile;
  if (phase !== 'playing') return done;
  return Math.min(TRICKS_PER_DEAL, done + 1);
}

/** Legal-suit hint: the led suit when following is forced, else null. */
export function mustFollowSuit(
  hand: string[],
  legal: string[],
  currentTrick: { card: string }[],
): CourtpieceSuit | null {
  const lead = currentTrick[0];
  if (!lead) return null;
  const led = cardSuit(lead.card);
  if (legal.length === 0 || legal.length === hand.length) return null;
  return legal.every((c) => cardSuit(c) === led) ? led : null;
}

export type DealRecord = {
  handNumber: number;
  trump: CourtpieceSuit | null;
  callerSeat: number | null;
  callerName: string | null;
  tricks: [number, number];
  winningTeam: CpTeam;
  handsAwarded: number;
  court: boolean;
  /** 4 on a court, 1 otherwise (server deals only). */
  stakeMultiplier?: number;
};

/** Append a deal once (keyed by hand number). */
export function recordDeal(history: DealRecord[], next: DealRecord): DealRecord[] {
  if (history.some((d) => d.handNumber === next.handNumber)) return history;
  return [...history, next].sort((a, b) => a.handNumber - b.handNumber);
}

/**
 * Overlapping fan layout for a hand: returns the left offset (px) of each card.
 * Cards overlap so the whole hand fits `width`; never spread wider than `cardWidth * maxSpread`.
 */
export function fanOffsets(count: number, width: number, cardWidth: number, maxSpread = 0.72): number[] {
  if (count <= 0) return [];
  if (count === 1) return [Math.max(0, (width - cardWidth) / 2)];
  const step = Math.min(cardWidth * maxSpread, (width - cardWidth) / (count - 1));
  const used = step * (count - 1) + cardWidth;
  const start = Math.max(0, (width - used) / 2);
  return Array.from({ length: count }, (_, i) => Math.round(start + i * Math.max(0, step)));
}

/** Two-tap play: first tap raises, second tap on the same raised card plays it. */
export function tapCard(
  raised: string | null,
  card: string,
  playable: boolean,
): { raised: string | null; play: string | null } {
  if (!playable) return { raised, play: null };
  if (raised === card) return { raised: null, play: card };
  return { raised: card, play: null };
}

/** Invite codes are 4–8 digits; anything else is treated as a board id. */
export function looksLikeInviteCode(value: string): boolean {
  return /^\d{4,8}$/.test(value);
}
