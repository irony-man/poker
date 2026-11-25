/**
 * Pure UI helpers for the Court Piece table (no React).
 * Reuses the existing engine/server protocol: team 0 = seats 0+2 ("Gold"), team 1 = seats 1+3 ("Teal").
 */
import type { CourtpieceRulesVariant, CourtpieceSuit } from '@poker/protocol';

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

export const RULES_VARIANTS: CourtpieceRulesVariant[] = ['classic', 'classic_full', 'hokm'];

export const VARIANT_META: Record<
  CourtpieceRulesVariant,
  { label: string; short: string; blurb: string; badge?: string }
> = {
  classic: {
    label: 'Classic',
    short: 'Classic',
    blurb: 'Full 13-card deal, the player left of the dealer calls trump. Most tricks wins the deal.',
    badge: 'Most played',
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
  if (v === 'classic_full' || v === 'hokm' || v === 'classic') return VARIANT_META[v].label;
  return 'Classic';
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
export function currentTrickNumber(tricks: [number, number], phase: string): number {
  if (phase !== 'playing') return tricks[0] + tricks[1];
  return Math.min(TRICKS_PER_DEAL, tricks[0] + tricks[1] + 1);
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
