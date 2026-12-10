import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { cardToString, type Card } from './cards.js';
import { createEmptyTable, sitDown, startHand, type TableConfig } from './hand.js';
import { buildStreamingDeck } from './streaming-deal.js';

const config: TableConfig = {
  maxSeats: 6,
  smallBlind: 5,
  bigBlind: 10,
  buyIn: 1000,
  turnTimeMs: 15000,
};

function popHoles(deck: Card[], players: number): { holes: [Card, Card][]; flop: Card[] } {
  const d = deck.slice();
  const holes: [Card, Card][] = [];
  for (let i = 0; i < players; i++) holes.push([d[0]!, d[0]!]);
  for (let round = 0; round < 2; round++) {
    for (let i = 0; i < players; i++) holes[i]![round as 0 | 1] = d.pop()!;
  }
  d.pop();
  const flop = [d.pop()!, d.pop()!, d.pop()!];
  return { holes, flop };
}

function splashy(a: Card, b: Card): boolean {
  if (a.rank === b.rank && a.rank >= 6) return true;
  if (a.suit === b.suit && (a.rank === 14 || b.rank === 14)) return true;
  if (a.suit === b.suit && Math.abs(a.rank - b.rank) <= 2 && Math.min(a.rank, b.rank) >= 5) {
    return true;
  }
  return Math.min(a.rank, b.rank) >= 11;
}

function connects(hole: [Card, Card], flop: Card[]): boolean {
  if (hole.some((card) => flop.some((board) => board.rank === card.rank))) return true;
  if (hole[0].suit === hole[1].suit) {
    return flop.filter((card) => card.suit === hole[0].suit).length >= 2;
  }
  return false;
}

function assertFreshDeck(deck: Card[]): void {
  expect(deck).toHaveLength(52);
  expect(new Set(deck.map(cardToString)).size).toBe(52);
}

describe('buildStreamingDeck', () => {
  it('keeps a full unique deck in every mode', () => {
    for (const mode of ['fair', 'juiced', 'mix'] as const) {
      for (let n = 0; n < 40; n++) {
        assertFreshDeck(buildStreamingDeck(6, randomBytes, mode));
      }
    }
  });

  it('deals more strong hands and connected boards than a fair shuffle', () => {
    const trials = 200;
    const score = (mode: 'fair' | 'juiced') => {
      let splashyDeals = 0;
      let connected = 0;
      for (let n = 0; n < trials; n++) {
        const { holes, flop } = popHoles(buildStreamingDeck(6, randomBytes, mode), 6);
        const strong = holes.filter(([a, b]) => splashy(a, b));
        if (strong.length >= 2) splashyDeals += 1;
        if (strong.some((hole) => connects(hole, flop))) connected += 1;
      }
      return { splashyDeals: splashyDeals / trials, connected: connected / trials };
    };

    const fair = score('fair');
    const juiced = score('juiced');
    expect(juiced.splashyDeals).toBeGreaterThan(0.85);
    expect(juiced.splashyDeals).toBeGreaterThan(fair.splashyDeals + 0.4);
    expect(juiced.connected).toBeGreaterThan(0.7);
    expect(juiced.connected).toBeGreaterThan(fair.connected + 0.25);
  });
});

describe('startHand streaming', () => {
  it('deals each player two unique hole cards', () => {
    let state = createEmptyTable(config);
    state = sitDown(state, 0, 'u1', 'Shivam', 500).state;
    state = sitDown(state, 1, 'u2', 'Bot', 500).state;
    state = sitDown(state, 2, 'u3', 'Guest', 500).state;
    const result = startHand(state, config, 'stream-1', randomBytes, { streaming: true });
    expect(result.ok).toBe(true);
    const seen = new Set<string>();
    for (const player of result.state.players) {
      if (!player.holeCards) continue;
      for (const card of player.holeCards) {
        const key = cardToString(card);
        expect(seen.has(key)).toBe(false);
        seen.add(key);
      }
    }
    expect(seen.size).toBe(6);
    expect(result.state.deck.length).toBe(52 - 6);
  });
});
