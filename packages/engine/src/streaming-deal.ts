import { createDeck, shuffle, SUITS, type Card, type Rank, type Suit } from './cards.js';

export type StreamingDeckMode = 'mix' | 'juiced' | 'fair';

/** Share of streaming-mode hands that use the livelier deck. The rest stay fair. */
const JUICE_RATE = 0.62;

type Rng = (n: number) => Uint8Array;

function u32(randomBytes: Rng): number {
  const b = randomBytes(4);
  return ((b[0]! << 24) | (b[1]! << 16) | (b[2]! << 8) | b[3]!) >>> 0;
}

function int(randomBytes: Rng, n: number): number {
  if (n <= 1) return 0;
  return u32(randomBytes) % n;
}

function hit(randomBytes: Rng, p: number): boolean {
  return u32(randomBytes) / 4294967296 < p;
}

function shuffleIn<T>(items: T[], randomBytes: Rng): T[] {
  const arr = items.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = int(randomBytes, i + 1);
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
  return arr;
}

function takeAt(cards: Card[], index: number): Card {
  return cards.splice(index, 1)[0]!;
}

function takePair(cards: Card[], ranks: Rank[], randomBytes: Rng): [Card, Card] | null {
  for (const rank of shuffleIn(ranks, randomBytes)) {
    const idxs: number[] = [];
    for (let i = 0; i < cards.length; i++) {
      if (cards[i]!.rank === rank) idxs.push(i);
    }
    if (idxs.length < 2) continue;
    const i1 = idxs[int(randomBytes, idxs.length)]!;
    const others = idxs.filter((i) => i !== i1);
    const i2 = others[int(randomBytes, others.length)]!;
    const hi = Math.max(i1, i2);
    const lo = Math.min(i1, i2);
    const hiCard = takeAt(cards, hi);
    const loCard = takeAt(cards, lo);
    return [loCard, hiCard];
  }
  return null;
}

function takeSameSuit(
  cards: Card[],
  rankA: Rank,
  rankB: Rank,
  randomBytes: Rng,
): [Card, Card] | null {
  for (const suit of shuffleIn([...SUITS], randomBytes)) {
    const i1 = cards.findIndex((c) => c.rank === rankA && c.suit === suit);
    const i2 = cards.findIndex((c) => c.rank === rankB && c.suit === suit);
    if (i1 < 0 || i2 < 0) continue;
    const hi = Math.max(i1, i2);
    const lo = Math.min(i1, i2);
    const hiCard = takeAt(cards, hi);
    const loCard = takeAt(cards, lo);
    return [loCard, hiCard];
  }
  return null;
}

function takeSuitedConnector(cards: Card[], randomBytes: Rng): [Card, Card] | null {
  const gap = hit(randomBytes, 0.72) ? 1 : 2;
  const lows: Rank[] = [];
  for (let rank = 5; rank <= 14 - gap; rank++) lows.push(rank as Rank);
  for (const low of shuffleIn(lows, randomBytes)) {
    const high = (low + gap) as Rank;
    const dealt = takeSameSuit(cards, low, high, randomBytes);
    if (dealt) return dealt;
  }
  return null;
}

function takeBroadway(cards: Card[], randomBytes: Rng): [Card, Card] | null {
  const highs: Rank[] = [14, 13, 12, 11];
  const pairs: [Rank, Rank][] = [];
  for (let i = 0; i < highs.length; i++) {
    for (let j = i + 1; j < highs.length; j++) pairs.push([highs[i]!, highs[j]!]);
  }
  for (const [a, b] of shuffleIn(pairs, randomBytes)) {
    if (hit(randomBytes, 0.62)) {
      const suited = takeSameSuit(cards, a, b, randomBytes);
      if (suited) return suited;
    }
    const i1 = cards.findIndex((c) => c.rank === a);
    if (i1 < 0) continue;
    const i2 = cards.findIndex((c, idx) => idx !== i1 && c.rank === b);
    if (i2 < 0) continue;
    const hi = Math.max(i1, i2);
    const lo = Math.min(i1, i2);
    const hiCard = takeAt(cards, hi);
    const loCard = takeAt(cards, lo);
    return [loCard, hiCard];
  }
  return null;
}

function takeSuitedAce(cards: Card[], randomBytes: Rng): [Card, Card] | null {
  const kickers: Rank[] = [];
  for (let rank = 13; rank >= 2; rank--) kickers.push(rank as Rank);
  for (const kicker of shuffleIn(kickers, randomBytes).slice(0, 6)) {
    const dealt = takeSameSuit(cards, 14, kicker, randomBytes);
    if (dealt) return dealt;
  }
  return null;
}

type HoleKind = 'premium_pair' | 'mid_pair' | 'broadway' | 'suited_connector' | 'suited_ace';

const HOLE_KINDS: { kind: HoleKind; weight: number }[] = [
  { kind: 'premium_pair', weight: 24 },
  { kind: 'mid_pair', weight: 16 },
  { kind: 'broadway', weight: 22 },
  { kind: 'suited_connector', weight: 22 },
  { kind: 'suited_ace', weight: 16 },
];

function pickKind(randomBytes: Rng): HoleKind {
  const total = HOLE_KINDS.reduce((sum, row) => sum + row.weight, 0);
  let roll = int(randomBytes, total);
  for (const row of HOLE_KINDS) {
    if (roll < row.weight) return row.kind;
    roll -= row.weight;
  }
  return 'broadway';
}

function takeExciting(cards: Card[], randomBytes: Rng): [Card, Card] | null {
  const order = shuffleIn(
    [pickKind(randomBytes), ...HOLE_KINDS.map((row) => row.kind)],
    randomBytes,
  );
  const seen = new Set<HoleKind>();
  for (const kind of order) {
    if (seen.has(kind)) continue;
    seen.add(kind);
    const dealt = takeKind(cards, kind, randomBytes);
    if (dealt) return dealt;
  }
  return null;
}

function takeKind(cards: Card[], kind: HoleKind, randomBytes: Rng): [Card, Card] | null {
  if (kind === 'premium_pair') return takePair(cards, [14, 13, 12, 11], randomBytes);
  if (kind === 'mid_pair') return takePair(cards, [10, 9, 8, 7, 6], randomBytes);
  if (kind === 'broadway') return takeBroadway(cards, randomBytes);
  if (kind === 'suited_connector') return takeSuitedConnector(cards, randomBytes);
  return takeSuitedAce(cards, randomBytes);
}

function takeAny(cards: Card[], randomBytes: Rng): Card | null {
  if (cards.length === 0) return null;
  return takeAt(cards, int(randomBytes, cards.length));
}

function takeTwo(cards: Card[], randomBytes: Rng): [Card, Card] | null {
  const a = takeAny(cards, randomBytes);
  const b = takeAny(cards, randomBytes);
  if (!a || !b) return null;
  return [a, b];
}

function pushCard(flop: Card[], card: Card | null): void {
  if (card && flop.length < 3) flop.push(card);
}

function takeRank(cards: Card[], rank: Rank, randomBytes: Rng): Card | null {
  const idxs: number[] = [];
  for (let i = 0; i < cards.length; i++) {
    if (cards[i]!.rank === rank) idxs.push(i);
  }
  if (idxs.length === 0) return null;
  return takeAt(cards, idxs[int(randomBytes, idxs.length)]!);
}

function takeSuit(cards: Card[], suit: Suit, randomBytes: Rng, avoid: Rank[]): Card | null {
  const idxs: number[] = [];
  for (let i = 0; i < cards.length; i++) {
    const card = cards[i]!;
    if (card.suit === suit && !avoid.includes(card.rank)) idxs.push(i);
  }
  if (idxs.length === 0) {
    for (let i = 0; i < cards.length; i++) {
      if (cards[i]!.suit === suit) idxs.push(i);
    }
  }
  if (idxs.length === 0) return null;
  return takeAt(cards, idxs[int(randomBytes, idxs.length)]!);
}

/** Flop that pairs, flushes, or straightens at least one featured hand. */
function buildFlop(cards: Card[], holes: [Card, Card][], randomBytes: Rng): Card[] | null {
  const flop: Card[] = [];
  const primary = holes[int(randomBytes, holes.length)]!;
  const [a, b] = primary;

  if (a.rank === b.rank) pushCard(flop, takeRank(cards, a.rank, randomBytes));

  if (a.suit === b.suit) {
    while (flop.filter((c) => c.suit === a.suit).length < 2 && flop.length < 3) {
      const card = takeSuit(cards, a.suit, randomBytes, [a.rank, b.rank]);
      if (!card) break;
      flop.push(card);
    }
  }

  if (a.rank !== b.rank) {
    const hi = Math.max(a.rank, b.rank) as Rank;
    if (!flop.some((c) => c.rank === hi)) pushCard(flop, takeRank(cards, hi, randomBytes));
    const gap = Math.abs(a.rank - b.rank);
    if (gap <= 2 && flop.length < 3) {
      const low = Math.min(a.rank, b.rank);
      const want = [low - 1, low - 2, hi + 1, hi + 2].filter(
        (rank) => rank >= 2 && rank <= 14,
      ) as Rank[];
      if (want.length > 0) {
        const rank = want[int(randomBytes, want.length)]!;
        if (!flop.some((c) => c.rank === rank)) pushCard(flop, takeRank(cards, rank, randomBytes));
      }
    }
  }

  const other = holes.find((hole) => hole !== primary);
  if (other && flop.length < 3) {
    const [c, d] = other;
    if (c.rank === d.rank && !flop.some((card) => card.rank === c.rank)) {
      pushCard(flop, takeRank(cards, c.rank, randomBytes));
    } else if (c.suit === d.suit && flop.filter((card) => card.suit === c.suit).length < 2) {
      pushCard(flop, takeSuit(cards, c.suit, randomBytes, [c.rank, d.rank]));
    } else {
      const hi = Math.max(c.rank, d.rank) as Rank;
      if (!flop.some((card) => card.rank === hi)) pushCard(flop, takeRank(cards, hi, randomBytes));
    }
  }

  while (flop.length < 3) {
    const card = takeAny(cards, randomBytes);
    if (!card) return null;
    flop.push(card);
  }
  return flop;
}

function buildRunout(
  cards: Card[],
  holes: [Card, Card][],
  flop: Card[],
  randomBytes: Rng,
): { turn: Card; river: Card } | null {
  let turn: Card | null = null;
  let river: Card | null = null;
  const suited = holes.find(([a, b]) => a.suit === b.suit);
  if (suited && hit(randomBytes, 0.42)) {
    const suit = suited[0].suit;
    const have = flop.filter((c) => c.suit === suit).length;
    if (have >= 2 && have < 4) {
      const complete = takeSuit(cards, suit, randomBytes, []);
      if (complete) {
        if (hit(randomBytes, 0.5)) turn = complete;
        else river = complete;
      }
    }
  }
  const paired = holes.find(
    ([a, b]) => a.rank === b.rank && !flop.some((c) => c.rank === a.rank),
  );
  if (paired && hit(randomBytes, 0.34)) {
    const setCard = takeRank(cards, paired[0].rank, randomBytes);
    if (setCard) {
      if (!turn) turn = setCard;
      else if (!river) river = setCard;
    }
  }
  if (!turn) turn = takeAny(cards, randomBytes);
  if (!river) river = takeAny(cards, randomBytes);
  if (!turn || !river) return null;
  return { turn, river };
}

function tryJuiced(playerCount: number, randomBytes: Rng): Card[] | null {
  const cards = createDeck();
  const featuredCount = playerCount >= 2 ? 2 : 1;
  const featured = new Set<number>();
  while (featured.size < featuredCount) featured.add(int(randomBytes, playerCount));

  const holes: [Card, Card][] = [];
  for (let i = 0; i < playerCount; i++) {
    let hole: [Card, Card] | null = null;
    if (featured.has(i)) hole = takeExciting(cards, randomBytes);
    else if (hit(randomBytes, 0.4)) hole = takeKind(cards, pickKind(randomBytes), randomBytes);
    hole = hole ?? takeTwo(cards, randomBytes);
    if (!hole) return null;
    holes.push(hole);
  }

  const featuredHoles = holes.filter((_, i) => featured.has(i));
  const flop = buildFlop(cards, featuredHoles, randomBytes);
  if (!flop) return null;
  const runout = buildRunout(cards, featuredHoles, flop, randomBytes);
  if (!runout) return null;
  const burns = [takeAny(cards, randomBytes), takeAny(cards, randomBytes), takeAny(cards, randomBytes)];
  if (burns.some((card) => !card)) return null;

  const sequence: Card[] = [];
  for (let round = 0; round < 2; round++) {
    for (let i = 0; i < playerCount; i++) sequence.push(holes[i]![round]!);
  }
  sequence.push(burns[0]!, flop[0]!, flop[1]!, flop[2]!, burns[1]!, runout.turn, burns[2]!, runout.river);

  const rest = shuffle(cards, randomBytes);
  const deck = [...rest, ...sequence.slice().reverse()];
  if (deck.length !== 52) return null;
  const seen = new Set(deck.map((c) => `${c.rank}${c.suit}`));
  if (seen.size !== 52) return null;
  return deck;
}

/**
 * Deck consumed by `pop()` in deal order: two hole-card rounds, then
 * burn/flop/burn/turn/burn/river. Juiced deals put premium hands, suited
 * cards, and a connecting board on the table more often than a fair shuffle.
 * Featured seats are chosen at random, so the livelier cards are not reserved
 * for any one player.
 */
export function buildStreamingDeck(
  playerCount: number,
  randomBytes: Rng,
  mode: StreamingDeckMode = 'mix',
): Card[] {
  const fair = () => shuffle(createDeck(), randomBytes);
  if (playerCount < 2 || playerCount > 9) return fair();
  if (mode === 'fair') return fair();
  if (mode !== 'juiced' && !hit(randomBytes, JUICE_RATE)) return fair();
  return tryJuiced(playerCount, randomBytes) ?? fair();
}
