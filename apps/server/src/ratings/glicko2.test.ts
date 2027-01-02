import { describe, expect, it } from 'vitest';
import { defaultGlicko, inflateDeviation, updateGlicko } from './glicko2.js';
import { MAX_HAND_WEIGHT, scoreContest, scoreHand } from './scoring.js';

describe('Glicko-2', () => {
  it("matches Glickman's worked example", () => {
    const opp = (rating: number, deviation: number) => ({ rating, deviation, volatility: 0.06 });
    const next = updateGlicko({ rating: 1500, deviation: 200, volatility: 0.06 }, [
      { opponent: opp(1400, 30), score: 1 },
      { opponent: opp(1550, 100), score: 0 },
      { opponent: opp(1700, 300), score: 0 },
    ]);
    expect(next.rating).toBeCloseTo(1464.06, 1);
    expect(next.deviation).toBeCloseTo(151.52, 1);
    expect(next.volatility).toBeCloseTo(0.05999, 4);
  });

  it('moves less for a lighter outcome', () => {
    const p = defaultGlicko();
    const full = updateGlicko(p, [{ opponent: p, score: 1, weight: 1 }], { inflate: false });
    const light = updateGlicko(p, [{ opponent: p, score: 1, weight: 0.05 }], { inflate: false });
    expect(light.rating).toBeGreaterThan(1500);
    expect(light.rating).toBeLessThan(full.rating);
    expect(light.deviation).toBeGreaterThan(full.deviation);
  });

  it('grows deviation over idle periods up to the cap', () => {
    const p = { rating: 1500, deviation: 100, volatility: 0.06 };
    expect(inflateDeviation(p, 10).deviation).toBeGreaterThan(100);
    expect(inflateDeviation(p, 1e6).deviation).toBe(350);
  });
});

describe('rating scoring', () => {
  it('splits one contest game across opponents and honours ties', () => {
    const event = scoreContest([
      { userId: 'a', place: 1 },
      { userId: 'b', place: 2, tieKey: 'k' },
      { userId: 'c', place: 3, tieKey: 'k' },
      { userId: 'bot:x', place: 4 },
    ]);
    expect(event.has('bot:x')).toBe(false);
    expect(event.get('a')).toEqual([
      { opponentId: 'b', score: 1, weight: 0.5 },
      { opponentId: 'c', score: 1, weight: 0.5 },
    ]);
    expect(event.get('b')!.find((o) => o.opponentId === 'c')!.score).toBe(0.5);
  });

  it('weights hands by big blinds and caps each player', () => {
    const small = scoreHand([{ userId: 'a', net: 10 }, { userId: 'b', net: -10 }], 10);
    expect(small.get('a')![0]!.weight).toBeCloseTo(MAX_HAND_WEIGHT / 10);
    const big = scoreHand(
      [{ userId: 'a', net: 400 }, { userId: 'b', net: -200 }, { userId: 'c', net: -200 }],
      10,
    );
    const total = big.get('a')!.reduce((s, o) => s + o.weight, 0);
    expect(total).toBeCloseTo(MAX_HAND_WEIGHT);
    expect(big.get('b')![0]).toMatchObject({ opponentId: 'a', score: 0 });
  });

  it('ignores chips exchanged with bots', () => {
    expect(scoreHand([{ userId: 'a', net: 100 }, { userId: 'bot:x', net: -100 }], 10).size).toBe(0);
    const mixed = scoreHand(
      [{ userId: 'a', net: 100 }, { userId: 'b', net: -50 }, { userId: 'bot:x', net: -50 }],
      10,
    );
    expect([...mixed.keys()].sort()).toEqual(['a', 'b']);
    expect(mixed.get('a')![0]!.weight).toBeCloseTo(MAX_HAND_WEIGHT / 2);
  });
});
