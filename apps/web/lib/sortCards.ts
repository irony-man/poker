import { parseCardPreviewCode } from '@/lib/cardCodeParse';

const RANKS = '23456789TJQKA';
const SUITS = 'shdc';

function cardOrder(code: string): number {
  const parsed = parseCardPreviewCode(code);
  if (parsed.rank === '?') return -1;
  const rank = RANKS.indexOf(parsed.engineCode[0]!);
  if (rank < 0) return -1;
  return rank * 4 + (3 - SUITS.indexOf(parsed.suitKey));
}

/** High-to-low rank (ace high), then ♠ ♥ ♦ ♣. Unknown codes go last. */
export function compareCards(a: string, b: string): number {
  return cardOrder(b) - cardOrder(a);
}

/** Sorted copy of card codes for display. */
export function sortCards<T extends string>(cards: readonly T[]): T[] {
  return [...cards].sort(compareCards);
}

/** Same as `sortCards`, keeping the hole-card pair shape and nullish values. */
export function sortHoleCards<T extends readonly string[] | null | undefined>(cards: T): T {
  return (cards ? sortCards(cards) : cards) as T;
}
