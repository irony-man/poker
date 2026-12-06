import { describe, expect, it } from 'vitest';
import { parseRecapYear, recapYearBounds } from '@poker/protocol';
import {
  buildRecapYear,
  parseStoredRecapPayload,
  withRecapIdentity,
} from './recap.js';
import type { TogetherHandRow, TogetherTableMeta } from './tables-together.js';

function result(body: unknown): string {
  return JSON.stringify(body);
}

function hand(
  overrides: Partial<TogetherHandRow> & { resultJson: string },
): TogetherHandRow {
  return {
    id: overrides.id ?? 'h1',
    tableId: overrides.tableId ?? 't1',
    handId: overrides.handId ?? 'hand-1',
    contestId: overrides.contestId ?? null,
    startedAt: overrides.startedAt ?? Date.UTC(2025, 5, 15),
    endedAt: overrides.endedAt ?? Date.UTC(2025, 5, 15, 0, 5),
    resultJson: overrides.resultJson,
  };
}

const identity = {
  username: 'shivam',
  name: 'Shivam',
  avatarId: 1,
  avatarUrl: null as string | null,
};

const tables = new Map<string, TogetherTableMeta>([
  ['t1', { name: 'Low Stakes', smallBlind: 5, bigBlind: 10, maxSeats: 6, isPrivate: false }],
  ['t2', { name: 'Bot Night', smallBlind: 1, bigBlind: 2, maxSeats: 6, isPrivate: true }],
]);

describe('recap year helpers', () => {
  it('parses years and builds UTC bounds', () => {
    const current = new Date().getUTCFullYear();
    expect(parseRecapYear(String(current))).toBe(current);
    expect(parseRecapYear('2019')).toBeNull();
    const { since, before } = recapYearBounds(2025);
    expect(new Date(since).toISOString()).toBe('2025-01-01T00:00:00.000Z');
    expect(new Date(before).toISOString()).toBe('2026-01-01T00:00:00.000Z');
  });

  it('parses stored payloads and overlays identity', () => {
    const payload = buildRecapYear({
      year: 2025,
      viewerId: 'viewer',
      identity,
      hands: [],
      tables,
      truncated: false,
    });
    expect(parseStoredRecapPayload(payload)?.year).toBe(2025);
    expect(parseStoredRecapPayload({ nope: true })).toBeNull();
    const overlaid = withRecapIdentity(payload, {
      username: 'newname',
      name: 'New',
      avatarId: 3,
      avatarUrl: 'https://example.com/a.png',
    });
    expect(overlaid.username).toBe('newname');
    expect(overlaid.avatarUrl).toBe('https://example.com/a.png');
    expect(overlaid.hands).toBe(0);
  });
});

describe('buildRecapYear', () => {
  it('returns empty zeros when there are no hands', () => {
    const payload = buildRecapYear({
      year: 2025,
      viewerId: 'viewer',
      identity,
      hands: [],
      tables,
      truncated: false,
    });
    expect(payload).toMatchObject({
      year: 2025,
      username: 'shivam',
      hands: 0,
      tables: 0,
      handsWon: 0,
      winRate: 0,
      netChips: 0,
      biggestPot: 0,
      bestHandName: null,
      rival: null,
      busiestMonth: null,
      complete: true,
    });
  });

  it('aggregates wins, pot, rival, and busiest month', () => {
    const vsPlayer = result({
      community: ['Qh', '5h', '8s', 'Ts', '5d'],
      winners: [{ seat: 0, amount: 40 }],
      players: [
        { seat: 0, userId: 'viewer', name: 'Shivam', revealed: true, holeCards: ['As', 'Ad'] },
        { seat: 1, userId: 'slick', name: 'slick', revealed: true, holeCards: ['Kc', 'Qc'] },
      ],
      actions: [
        { type: 'blinds_posted', sbSeat: 0, sb: 5, bbSeat: 1, bb: 10 },
        { type: 'action', seat: 0, action: 'raise', amount: 20 },
        { type: 'action', seat: 1, action: 'call', amount: 10 },
      ],
    });
    const vsBot = result({
      community: [],
      winners: [{ seat: 0, amount: 4 }],
      players: [
        { seat: 0, userId: 'viewer', name: 'Shivam', revealed: false, holeCards: ['Kh', 'Kd'] },
        { seat: 1, userId: 'bot:tight:a', name: 'Tia', revealed: false, holeCards: ['7c', '2d'] },
      ],
      actions: [
        { type: 'blinds_posted', sbSeat: 1, sb: 1, bbSeat: 0, bb: 2 },
        { type: 'action', seat: 1, action: 'fold', amount: 0 },
      ],
    });
    const hands: TogetherHandRow[] = [
      hand({
        id: 'a',
        tableId: 't1',
        handId: '1',
        startedAt: Date.UTC(2025, 0, 10),
        resultJson: vsPlayer,
      }),
      hand({
        id: 'b',
        tableId: 't1',
        handId: '2',
        startedAt: Date.UTC(2025, 0, 11),
        resultJson: vsPlayer,
      }),
      hand({
        id: 'c',
        tableId: 't2',
        handId: '3',
        startedAt: Date.UTC(2025, 6, 1),
        resultJson: vsBot,
      }),
    ];

    const payload = buildRecapYear({
      year: 2025,
      viewerId: 'viewer',
      identity,
      hands,
      tables,
      truncated: false,
    });

    expect(payload.hands).toBe(3);
    expect(payload.tables).toBe(2);
    expect(payload.handsWon).toBeGreaterThan(0);
    expect(payload.biggestPot).toBeGreaterThan(0);
    expect(payload.biggestPotTableName).toBe('Low Stakes');
    expect(payload.bestHandName).toBeTruthy();
    expect(payload.vsPlayers.hands).toBe(2);
    expect(payload.vsBots.hands).toBe(1);
    expect(payload.rival).toEqual({ name: 'slick', hands: 2 });
    expect(payload.busiestMonth).toEqual({ month: 1, hands: 2 });
    expect(payload.complete).toBe(true);
  });

  it('marks incomplete when truncated', () => {
    const payload = buildRecapYear({
      year: 2025,
      viewerId: 'viewer',
      identity,
      hands: [],
      tables,
      truncated: true,
    });
    expect(payload.complete).toBe(false);
  });

  it('picks the rival with the most shared hands', () => {
    const make = (otherId: string, otherName: string) =>
      result({
        community: [],
        winners: [{ seat: 0, amount: 10 }],
        players: [
          { seat: 0, userId: 'viewer', name: 'Shivam', revealed: false, holeCards: ['As', 'Kh'] },
          { seat: 1, userId: otherId, name: otherName, revealed: false, holeCards: ['2c', '7d'] },
        ],
        actions: [
          { type: 'blinds_posted', sbSeat: 1, sb: 5, bbSeat: 0, bb: 5 },
          { type: 'action', seat: 1, action: 'fold', amount: 0 },
        ],
      });

    const hands: TogetherHandRow[] = [
      hand({ id: '1', handId: '1', startedAt: Date.UTC(2025, 2, 1), resultJson: make('alice', 'Alice') }),
      hand({ id: '2', handId: '2', startedAt: Date.UTC(2025, 2, 2), resultJson: make('bob', 'Bob') }),
      hand({ id: '3', handId: '3', startedAt: Date.UTC(2025, 2, 3), resultJson: make('bob', 'Bob') }),
      hand({ id: '4', handId: '4', startedAt: Date.UTC(2025, 2, 4), resultJson: make('bob', 'Bob') }),
    ];

    const payload = buildRecapYear({
      year: 2025,
      viewerId: 'viewer',
      identity,
      hands,
      tables,
      truncated: false,
    });
    expect(payload.rival).toEqual({ name: 'Bob', hands: 3 });
  });
});
