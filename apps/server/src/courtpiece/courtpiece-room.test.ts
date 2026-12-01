import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CourtpieceMatchRecord } from '@poker/protocol';
import { CourtpieceRoomManager } from './courtpiece-room.js';
import { computeStats, toListItem } from './courtpiece-stats.js';

function manager() {
  const m = new CourtpieceRoomManager();
  const records: CourtpieceMatchRecord[] = [];
  const settled: { userId: string; amount: number }[][] = [];
  m.setHooks({
    canAfford: (userId) => userId !== 'broke',
    settleDeal: (_id, deltas) => settled.push(deltas),
    recordMatch: (r) => records.push(r),
  });
  return { m, records, settled };
}

describe('CourtpieceRoom rules', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('creates a Sir table with the host’s rules and shows them in the view', () => {
    const { m } = manager();
    const meta = m.create({
      name: 'Chai & Cards',
      hostUserId: 'host',
      rulesVariant: 'double_sir',
      matchLength: 'best_of_5',
      stakePerDeal: 250,
      turnTimeMs: 0,
      botDifficulty: 'hard',
      visibility: 'public',
    });
    const room = m.get(meta.id)!;
    const view = room.toPublicView();
    expect(view).toMatchObject({
      rulesVariant: 'double_sir',
      matchLength: 'best_of_5',
      handsToWin: 3,
      stakePerDeal: 250,
      turnTimeMs: 0,
      botDifficulty: 'hard',
      visibility: 'public',
      pile: 0,
      deals: [],
    });
    expect(m.listPublic().map((t) => t.courtpieceId)).toEqual([meta.id]);
  });

  it('blocks a player who can’t cover a court at a staked table', () => {
    const { m } = manager();
    const meta = m.create({ name: 'x', hostUserId: 'host', rulesVariant: 'single_sir', stakePerDeal: 1000 });
    const room = m.get(meta.id)!;
    expect(room.sit('broke', 'Broke', 0)).toMatchObject({ ok: false });
    expect(room.sit('rich', 'Rich', 0)).toMatchObject({ ok: true });
  });

  it('only the host can change rules or swap partners', () => {
    const { m } = manager();
    const meta = m.create({ name: 'x', hostUserId: 'host', rulesVariant: 'single_sir' });
    const room = m.get(meta.id)!;
    expect(room.configure('guest', { stakePerDeal: 100 }).ok).toBe(false);
    expect(room.configure('host', { rulesVariant: 'double_sir', stakePerDeal: 100, visibility: 'public' }).ok).toBe(true);
    expect(room.toPublicView()).toMatchObject({ rulesVariant: 'double_sir', stakePerDeal: 100, visibility: 'public' });
    room.sit('host', 'Host', 0);
    room.sit('a', 'A', 1);
    room.sit('b', 'B', 2);
    expect(room.swapPartners('a').ok).toBe(false);
    expect(room.swapPartners('host').ok).toBe(true);
    expect(room.state.seats.map((s) => s.userId)).toEqual(['host', null, 'a', 'b']);
  });

  it('plays a full bot-backed match with the turn timer off and records it', () => {
    const { m, records } = manager();
    const meta = m.create({
      name: 'Quick',
      hostUserId: 'host',
      rulesVariant: 'single_sir',
      matchLength: 'best_of_5',
      turnTimeMs: 0,
      botDifficulty: 'medium',
    });
    const room = m.get(meta.id)!;
    room.sit('host', 'Host', 0);
    room.addBot('host', undefined, 3);
    room.setReady('host', true);
    expect(room.state.phase).toBe('choosing_trump');
    let guard = 0;
    while (room.state.phase !== 'finished' && guard++ < 2000) {
      const toAct = room.state.toAct;
      if (toAct === 0) {
        // The human seat has no timer: act for it.
        expect(room.toPublicView().turnEndsAt).toBeNull();
        if (room.state.phase === 'choosing_trump') room.setTrumpSuit('host', 's');
        else {
          const you = room.state.seats[0]!.hand;
          const led = room.state.currentTrick[0]?.card.suit;
          const card = you.find((c) => c.suit === led) ?? you[0]!;
          room.play('host', `${'23456789TJQKA'[card.rank - 2]}${card.suit}`);
        }
      } else {
        vi.advanceTimersByTime(9000);
      }
    }
    expect(room.state.phase).toBe('finished');
    expect(records).toHaveLength(1);
    expect(records[0]!.players).toHaveLength(4);
    expect(records[0]!.deals.length).toBeGreaterThanOrEqual(3);
    expect(room.toPublicView().historyId).toBe(records[0]!.id);
    expect(room.toPublicView().stakesLive).toBe(false);
  });
});

describe('computeStats', () => {
  const base = (id: string, winnerTeam: 0 | 1, court = false): CourtpieceMatchRecord => ({
    id,
    courtpieceId: 'c',
    name: 't',
    finishedAt: 1,
    startedAt: 0,
    rulesVariant: 'double_sir',
    matchLength: 'best_of_5',
    stakePerDeal: 0,
    stakesLive: false,
    winnerTeam,
    teamHands: winnerTeam === 0 ? [3, 1] : [1, 3],
    courts: [court ? 1 : 0, 0],
    mvpSeat: 0,
    players: [
      { seat: 0, userId: 'me', name: 'Me', isBot: false, team: 0, stats: { tricks: 20, pickups: 2, cuts: 1, trumpCalls: 1, trumpCallsWon: 1, chips: 0 } },
      { seat: 1, userId: null, name: 'Bot1', isBot: true, team: 1, stats: { tricks: 5, pickups: 0, cuts: 0, trumpCalls: 1, trumpCallsWon: 0, chips: 0 } },
      { seat: 2, userId: 'meera', name: 'meera.k', isBot: false, team: 0, stats: { tricks: 10, pickups: 1, cuts: 0, trumpCalls: 1, trumpCallsWon: 1, chips: 0 } },
      { seat: 3, userId: null, name: 'Bot3', isBot: true, team: 1, stats: { tricks: 4, pickups: 0, cuts: 0, trumpCalls: 1, trumpCallsWon: 0, chips: 0 } },
    ],
    deals: [1, 2, 3, 4].map((n) => ({
      handNumber: n,
      callerSeat: 1,
      trump: 's' as const,
      tricks: [7, 3] as [number, number],
      winningTeam: 0 as const,
      court: court && n === 1,
      handsAwarded: 1,
      stakeMultiplier: 0,
      dealer: 0,
      trickLog: [],
    })),
  });

  it('counts matches, wins, courts, tricks per deal and the best partner', () => {
    const s = computeStats([base('a', 0, true), base('b', 0), base('c', 1)], 'me');
    expect(s).toMatchObject({ matches: 3, wins: 2, courts: 1, deals: 12, tricks: 60, tricksPerDeal: 5 });
    expect(s.winRate).toBeCloseTo(2 / 3);
    expect(s.bestPartner).toMatchObject({ name: 'meera.k', matches: 3, wins: 2 });
    expect(toListItem(base('a', 0), 'me')).toMatchObject({ dealCount: 4, youSeat: 0 });
  });

  it('is empty for a new player', () => {
    expect(computeStats([], 'me')).toMatchObject({ matches: 0, winRate: 0, bestPartner: null });
  });
});
