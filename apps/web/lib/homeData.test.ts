import { describe, expect, it } from 'vitest';
import type { WalletTrailEntry } from '@poker/protocol';
import type { PublicTableSummary } from '@/lib/api';
import { bankrollWindow, homeStats, liveStakeRows, plural, sparklinePaths } from './homeData';

const table = (stakeId: string, seated: number, max = 6): PublicTableSummary => ({
  tableId: `${stakeId}-${seated}`,
  inviteCode: 'X',
  name: stakeId,
  stakeId,
  seatedCount: seated,
  maxSeats: max,
  config: { maxSeats: max, smallBlind: 1, bigBlind: 2, buyIn: 100, turnTimeMs: 1000 },
});
const entry = (createdAt: number, delta: number, balanceAfter: number | null): WalletTrailEntry => ({
  id: String(createdAt),
  currency: 'chips',
  delta,
  balanceAfter,
  reason: 'table_cashout',
  refId: '',
  createdAt,
});

describe('liveStakeRows', () => {
  it('leaves seat counts unknown until tables load', () => {
    const rows = liveStakeRows(null);
    expect(rows.map((r) => r.stakeId)).toEqual(['micro', 'low', 'mid', 'high']);
    expect(rows.map((r) => r.buyIn)).toEqual([500, 1000, 2500, 5000]);
    expect(rows.every((r) => r.seated === null && r.openTables === null)).toBe(true);
  });
  it('uses the fullest open table per stake and skips full tables', () => {
    const rows = liveStakeRows([table('micro', 2), table('micro', 4), table('low', 6)]);
    expect(rows[0]).toMatchObject({ seated: 4, maxSeats: 6, openTables: 2 });
    expect(rows[1]).toMatchObject({ seated: 0, openTables: 0 });
  });
});

describe('homeStats', () => {
  it('returns null for sources that have not loaded', () => {
    expect(homeStats(null, null)).toEqual({
      seatedAtPublic: null,
      openTables: null,
      openSeats: null,
      contestsLive: null,
      contestsOpen: null,
    });
  });
  it('sums seats and counts running contests', () => {
    const s = homeStats([table('micro', 4), table('low', 6)], [
      { status: 'running' },
      { status: 'registering' },
      { status: 'completed' },
    ] as never);
    expect(s).toEqual({ seatedAtPublic: 10, openTables: 1, openSeats: 2, contestsLive: 1, contestsOpen: 2 });
  });
});

describe('bankrollWindow', () => {
  const DAY = 86_400_000;
  const now = 100 * DAY;
  it('uses the last entry before the window as the start balance', () => {
    const w = bankrollWindow([entry(now - 40 * DAY, 0, 1000), entry(now - 2 * DAY, 500, 1500)], {
      now,
      windowMs: 30 * DAY,
      currentBalance: 1500,
      complete: false,
    });
    expect(w?.delta).toBe(500);
    expect(w?.points[0]).toEqual({ t: now - 30 * DAY, v: 1000 });
  });
  it('is unknown when older history is not loaded', () => {
    expect(
      bankrollWindow([entry(now - 2 * DAY, 500, 1500)], {
        now,
        windowMs: 30 * DAY,
        currentBalance: 1500,
        complete: false,
      }),
    ).toBeNull();
  });
  it('derives the start from the first entry when the whole trail is loaded', () => {
    const w = bankrollWindow([entry(now - 2 * DAY, 500, 1500)], {
      now,
      windowMs: 30 * DAY,
      currentBalance: 1500,
      complete: true,
    });
    expect(w?.delta).toBe(500);
  });
  it('refuses legacy entries without balanceAfter', () => {
    expect(
      bankrollWindow([entry(now - 2 * DAY, 500, null)], {
        now,
        windowMs: 30 * DAY,
        currentBalance: 1500,
        complete: true,
      }),
    ).toBeNull();
  });
});

describe('sparklinePaths', () => {
  it('needs two points', () => {
    expect(sparklinePaths([{ t: 0, v: 1 }], 100, 40)).toBeNull();
  });
  it('draws a closed area under the line', () => {
    const p = sparklinePaths([{ t: 0, v: 1 }, { t: 10, v: 3 }], 100, 40);
    expect(p?.line.startsWith('M0.0,')).toBe(true);
    expect(p?.area.endsWith('Z')).toBe(true);
  });
});

describe('plural', () => {
  it('uses the singular label only for exactly one', () => {
    expect(plural(1, 'contest live', 'contests live')).toBe('contest live');
    expect(plural(2, 'contest live', 'contests live')).toBe('contests live');
    expect(plural(0, 'open table', 'open tables')).toBe('open tables');
  });
});
