import { rankChar, type Card, type Rank } from './cards.js';

/**
 * Order stated on the how-to-play screen, best first.
 * Trail, then pure sequence, sequence, color, pair, high card.
 * A-K-Q is the highest sequence. A-2-3 is second. Suits are never ranked.
 * K-A-2 is not a sequence. That wheel is the usual Teen Patti rule, and the
 * screens only name A-K-Q and A-2-3.
 */
export type HandCategory =
  | 'trail'
  | 'pure-sequence'
  | 'sequence'
  | 'color'
  | 'pair'
  | 'high-card';

export interface HandRank {
  category: HandCategory;
  /** Higher compares better. Same numbers are a tie, even if the suits differ. */
  kickers: number[];
  label: string;
}

const CATEGORY_STRENGTH: Record<HandCategory, number> = {
  trail: 6,
  'pure-sequence': 5,
  sequence: 4,
  color: 3,
  pair: 2,
  'high-card': 1,
};

const RANK_NAME: Record<number, string> = {
  14: 'Aces',
  13: 'Kings',
  12: 'Queens',
  11: 'Jacks',
  10: 'Tens',
  9: 'Nines',
  8: 'Eights',
  7: 'Sevens',
  6: 'Sixes',
  5: 'Fives',
  4: 'Fours',
  3: 'Threes',
  2: 'Twos',
};

function ranksDesc(cards: Card[]): Rank[] {
  return cards.map((c) => c.rank).sort((a, b) => b - a);
}

/** Strength of a 3-card run. A-K-Q is 13, A-2-3 is 12, K-Q-J is 11, down to 4-3-2. */
function sequenceStrength(ranks: Rank[]): number | null {
  const asc = [...ranks].sort((a, b) => a - b);
  const [a, b, c] = asc as [Rank, Rank, Rank];
  if (a === 2 && b === 3 && c === 14) return 12;
  if (b === a + 1 && c === b + 1) {
    if (c === 14) return 13;
    return c - 2;
  }
  return null;
}

function sameSuit(cards: Card[]): boolean {
  return cards.every((c) => c.suit === cards[0]!.suit);
}

export function rankHand(cards: readonly Card[]): HandRank {
  if (cards.length !== 3) throw new Error('Teen Patti hands are 3 cards');
  const hand = [cards[0]!, cards[1]!, cards[2]!];
  const desc = ranksDesc(hand);
  const [hi, mid, lo] = desc as [Rank, Rank, Rank];
  const run = sequenceStrength(desc);
  const flush = sameSuit(hand);

  if (hi === mid && mid === lo) {
    return { category: 'trail', kickers: [hi], label: `Trail of ${RANK_NAME[hi]}` };
  }
  if (run != null && flush) {
    return { category: 'pure-sequence', kickers: [run], label: 'Pure sequence' };
  }
  if (run != null) {
    return { category: 'sequence', kickers: [run], label: 'Sequence' };
  }
  if (flush) {
    return {
      category: 'color',
      kickers: [hi, mid, lo],
      label: `Color ${rankChar(hi)}-${rankChar(mid)}-${rankChar(lo)}`,
    };
  }
  if (hi === mid || mid === lo) {
    const pair = hi === mid ? hi : mid;
    const kicker = hi === mid ? lo : hi;
    return {
      category: 'pair',
      kickers: [pair, kicker],
      label: `Pair of ${RANK_NAME[pair]}`,
    };
  }
  return {
    category: 'high-card',
    kickers: [hi, mid, lo],
    label: `High card ${rankChar(hi)}-${rankChar(mid)}-${rankChar(lo)}`,
  };
}

/** 1 if a wins, -1 if b wins, 0 on a tie. Suits never break a tie. */
export function compareHands(a: readonly Card[], b: readonly Card[]): -1 | 0 | 1 {
  const ra = rankHand(a);
  const rb = rankHand(b);
  const cat = CATEGORY_STRENGTH[ra.category] - CATEGORY_STRENGTH[rb.category];
  if (cat !== 0) return cat > 0 ? 1 : -1;
  const n = Math.max(ra.kickers.length, rb.kickers.length);
  for (let i = 0; i < n; i++) {
    const d = (ra.kickers[i] ?? 0) - (rb.kickers[i] ?? 0);
    if (d !== 0) return d > 0 ? 1 : -1;
  }
  return 0;
}

export function categoryStrength(category: HandCategory): number {
  return CATEGORY_STRENGTH[category];
}
