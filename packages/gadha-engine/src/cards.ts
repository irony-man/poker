import {
  ACE_OF_SPADES,
  RANKS,
  SUITS,
  type Card,
  type Rank,
  type Suit,
} from './types.js';

const RANK_VALUE: Record<Rank, number> = {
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

const SUIT_SYMBOL: Record<Suit, string> = {
  s: '♠',
  h: '♥',
  d: '♦',
  c: '♣',
};

const SUIT_NAME: Record<Suit, string> = {
  s: 'Spades',
  h: 'Hearts',
  d: 'Diamonds',
  c: 'Clubs',
};

export function cardRank(card: Card): Rank {
  return card[0] as Rank;
}

export function cardSuit(card: Card): Suit {
  return card[1] as Suit;
}

export function rankValue(card: Card): number {
  return RANK_VALUE[cardRank(card)];
}

export function suitName(suit: Suit): string {
  return SUIT_NAME[suit];
}

export function suitSymbol(suit: Suit): string {
  return SUIT_SYMBOL[suit];
}

export function cardLabel(card: Card): string {
  const rank = cardRank(card);
  const shown = rank === 'T' ? '10' : rank;
  return `${shown}${SUIT_SYMBOL[cardSuit(card)]}`;
}

export function isCard(value: string): value is Card {
  return value.length === 2 && (RANKS as readonly string[]).includes(value[0]!) && (SUITS as readonly string[]).includes(value[1]!);
}

export function fullDeck(): Card[] {
  const deck: Card[] = [];
  for (const rank of RANKS) {
    for (const suit of SUITS) deck.push(`${rank}${suit}`);
  }
  return deck;
}

export function defaultShuffle<T>(items: readonly T[]): T[] {
    return shuffle(items);
}

export function shuffle<T>(items: readonly T[], rng: () => number = Math.random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const a = out[i]!;
    out[i] = out[j]!;
    out[j] = a;
  }
  return out;
}

export function highestCard(cards: readonly Card[]): Card {
  return cards.reduce((best, card) => (rankValue(card) > rankValue(best) ? card : best));
}

export function lowestCard(cards: readonly Card[]): Card {
  return cards.reduce((best, card) => (rankValue(card) < rankValue(best) ? card : best));
}

export { ACE_OF_SPADES };
