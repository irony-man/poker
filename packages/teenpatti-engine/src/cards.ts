/** Rank: 2=deuce … 14=Ace. Suit: c d h s. Suits are never ranked. */
export type Suit = 'c' | 'd' | 'h' | 's';
export type Rank = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14;

export interface Card {
  rank: Rank;
  suit: Suit;
}

export const SUITS: Suit[] = ['c', 'd', 'h', 's'];
export const RANKS: Rank[] = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];

const RANK_CHARS: Record<string, Rank> = {
  '2': 2,
  '3': 3,
  '4': 4,
  '5': 5,
  '6': 6,
  '7': 7,
  '8': 8,
  '9': 9,
  T: 10,
  J: 11,
  Q: 12,
  K: 13,
  A: 14,
};

const RANK_TO_CHAR: Record<number, string> = {
  2: '2',
  3: '3',
  4: '4',
  5: '5',
  6: '6',
  7: '7',
  8: '8',
  9: '9',
  10: 'T',
  11: 'J',
  12: 'Q',
  13: 'K',
  14: 'A',
};

export function cardToString(card: Card): string {
  return `${RANK_TO_CHAR[card.rank]}${card.suit}`;
}

export function rankChar(rank: Rank): string {
  return rank === 10 ? '10' : RANK_TO_CHAR[rank] ?? String(rank);
}

export function parseCard(s: string): Card {
  if (s.length !== 2) throw new Error(`Invalid card: ${s}`);
  const rank = RANK_CHARS[s[0]!.toUpperCase()];
  const suit = s[1]!.toLowerCase() as Suit;
  if (!rank || !SUITS.includes(suit)) throw new Error(`Invalid card: ${s}`);
  return { rank, suit };
}

export function createDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) deck.push({ rank, suit });
  }
  return deck;
}

/** Mulberry32. Returns the next seed so a later hand can shuffle again. */
export function shuffle<T>(arr: T[], seed: number): { items: T[]; seed: number } {
  let a = seed >>> 0;
  const rand = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const items = [...arr];
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = items[i]!;
    items[i] = items[j]!;
    items[j] = tmp;
  }
  return { items, seed: (Math.floor(rand() * 1_000_000_000) + 1) >>> 0 };
}
