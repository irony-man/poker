import { describe, expect, it } from 'vitest';
import {
  countBySuit,
  currentTrickNumber,
  fanOffsets,
  isCourt,
  looksLikeInviteCode,
  mustFollowSuit,
  recordDeal,
  seatPosition,
  sortHandCodes,
  tapCard,
  teamOfSeat,
  teamTricks,
  type DealRecord,
} from './courtpieceUi';

describe('seatPosition', () => {
  it('puts the viewer at the bottom and the partner opposite', () => {
    expect(seatPosition(2, 2)).toBe('bottom');
    expect(seatPosition(0, 2)).toBe('top');
    expect(seatPosition(3, 2)).toBe('left');
    expect(seatPosition(1, 2)).toBe('right');
  });
  it('uses seat 0 as the anchor when spectating', () => {
    expect(seatPosition(0, null)).toBe('bottom');
    expect(seatPosition(2, null)).toBe('top');
  });
});

describe('teams', () => {
  it('Gold is seats 0+2, Teal is seats 1+3', () => {
    expect([0, 1, 2, 3].map(teamOfSeat)).toEqual([0, 1, 0, 1]);
  });
  it('sums tricks per team', () => {
    expect(
      teamTricks([
        { team: 0, tricksThisHand: 3 },
        { team: 1, tricksThisHand: 1 },
        { team: 0, tricksThisHand: 2 },
        { team: 1, tricksThisHand: 0 },
      ]),
    ).toEqual([5, 1]);
  });
  it('detects a court (13–0)', () => {
    expect(isCourt([13, 0])).toBe(true);
    expect(isCourt([0, 13])).toBe(true);
    expect(isCourt([7, 6])).toBe(false);
    expect(isCourt(null)).toBe(false);
  });
});

describe('hand helpers', () => {
  it('sorts by suit then rank high to low', () => {
    expect(sortHandCodes(['2h', 'As', 'Th', 'Kc', '9s'])).toEqual(['As', '9s', 'Th', '2h', 'Kc']);
  });
  it('counts cards per suit', () => {
    expect(countBySuit(['As', 'Kh', 'Qh', '2c'])).toEqual({ s: 1, h: 2, d: 0, c: 1 });
  });
  it('reports a forced follow only when legal cards are all the led suit', () => {
    const hand = ['As', 'Ks', 'Th', '2c'];
    expect(mustFollowSuit(hand, ['As', 'Ks'], [{ card: '9s' }])).toBe('s');
    expect(mustFollowSuit(hand, hand, [{ card: '9d' }])).toBeNull();
    expect(mustFollowSuit(hand, hand, [])).toBeNull();
  });
  it('numbers the trick in play', () => {
    expect(currentTrickNumber([0, 0], 'playing')).toBe(1);
    expect(currentTrickNumber([1, 0], 'playing')).toBe(2);
    expect(currentTrickNumber([7, 6], 'between_hands')).toBe(13);
  });
});

describe('fanOffsets', () => {
  it('fits 13 overlapping cards inside the width', () => {
    const xs = fanOffsets(13, 360, 58);
    expect(xs).toHaveLength(13);
    expect(xs[0]).toBeGreaterThanOrEqual(0);
    expect(xs[12]! + 58).toBeLessThanOrEqual(360);
    expect(xs[1]! - xs[0]!).toBeLessThan(58);
  });
  it('centres a short hand without spreading past the max step', () => {
    const xs = fanOffsets(3, 1000, 58);
    expect(xs[1]! - xs[0]!).toBeLessThanOrEqual(Math.round(58 * 0.72) + 1);
    expect(xs[0]).toBeGreaterThan(400);
  });
  it('handles empty and single hands', () => {
    expect(fanOffsets(0, 300, 58)).toEqual([]);
    expect(fanOffsets(1, 300, 58)).toEqual([121]);
  });
});

describe('tapCard (two-tap play on touch)', () => {
  it('raises first, plays on second tap of the same card', () => {
    let st = tapCard(null, 'Qs', true);
    expect(st).toEqual({ raised: 'Qs', play: null });
    st = tapCard(st.raised, '5s', true);
    expect(st).toEqual({ raised: '5s', play: null });
    st = tapCard(st.raised, '5s', true);
    expect(st).toEqual({ raised: null, play: '5s' });
  });
  it('ignores unplayable cards', () => {
    expect(tapCard('Qs', 'Ah', false)).toEqual({ raised: 'Qs', play: null });
  });
});

describe('recordDeal', () => {
  const deal = (n: number): DealRecord => ({
    handNumber: n,
    trump: 'h',
    callerSeat: 1,
    callerName: 'x',
    tricks: [7, 6],
    winningTeam: 0,
    handsAwarded: 1,
    court: false,
  });
  it('records each hand once, in order', () => {
    let h: DealRecord[] = [];
    h = recordDeal(h, deal(2));
    h = recordDeal(h, deal(1));
    h = recordDeal(h, deal(2));
    expect(h.map((d) => d.handNumber)).toEqual([1, 2]);
  });
});

describe('looksLikeInviteCode', () => {
  it('accepts 4–8 digit codes only', () => {
    expect(looksLikeInviteCode('4829')).toBe(true);
    expect(looksLikeInviteCode('48291357')).toBe(true);
    expect(looksLikeInviteCode('123')).toBe(false);
    expect(looksLikeInviteCode('aB3xY9kLmQ')).toBe(false);
  });
});
