import { describe, expect, it } from 'vitest';
import type { ContestHandSummary } from '@poker/protocol';
import { contestDuration, contestEliminations, contestStackSeries } from './contestDerived';

function hand(
  handNumber: number,
  players: { userId: string; name: string; stack: number }[],
  winners: { name: string; amount: number }[] = [],
): ContestHandSummary {
  return {
    id: `h${handNumber}`,
    handNumber,
    startedAt: handNumber,
    endedAt: handNumber,
    winners: winners.map((winner) => ({ ...winner, handName: null })),
    resultJson: { players },
  };
}

describe('contest stack series', () => {
  it('reads stacks in hand order and records a bust', () => {
    const hands = [
      hand(2, [
        { userId: 'a', name: 'Ada', stack: 0 },
        { userId: 'b', name: 'Bo', stack: 1000 },
      ], [{ name: 'Bo', amount: 500 }]),
      hand(1, [
        { userId: 'a', name: 'Ada', stack: 400 },
        { userId: 'b', name: 'Bo', stack: 600 },
      ]),
    ];
    expect(contestStackSeries(hands).map((row) => row.handNumber)).toEqual([1, 2]);
    expect(contestEliminations(hands)).toEqual([
      { userId: 'a', name: 'Ada', handNumber: 2, byName: 'Bo' },
    ]);
  });

  it('formats a real start and end', () => {
    expect(contestDuration(0, 90 * 60_000)).toBe('1h 30m');
    expect(contestDuration(null, 10)).toBeNull();
  });
});
