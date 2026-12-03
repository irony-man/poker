import { describe, expect, it } from 'vitest';
import type { PublicPlayer, PublicTable } from '@/lib/store';
import {
  countdownSecond,
  formatRemaining,
  formatRoomCode,
  getLobbyBannerCopy,
  getLobbySeatCoords,
  getSeatStepperState,
  getStakeLabel,
  groupBotGroups,
  isBotDifficulty,
  isBotPlayer,
  isJustJoined,
  JUST_JOINED_MS,
  START_COUNTDOWN_MS,
} from './tableLobbyData';

function makePlayer(seat: number, userId: string | null = null, name: string | null = null): PublicPlayer {
  return {
    seat,
    userId,
    name,
    stack: userId ? 1000 : 0,
    bet: 0,
    status: userId ? 'active' : 'empty',
    hasCards: false,
    isDealer: false,
    isSmallBlind: false,
    isBigBlind: false,
    ready: true,
    actedThisRound: false,
    lastAction: null,
  };
}

function makeTable(overrides?: Partial<PublicTable>): PublicTable {
  return {
    tableId: 't1',
    name: "shivam's Table",
    isPrivate: true,
    hostUserId: 'u1',
    playMoney: true,
    lobby: true,
    config: {
      smallBlind: 5,
      bigBlind: 10,
      buyIn: 1000,
      maxSeats: 6,
      turnTimeMs: 20_000,
    },
    handId: 'h0',
    handNumber: 0,
    street: 'waiting',
    pot: 0,
    sidePots: [],
    community: [],
    currentSeat: null,
    currentBet: 0,
    minRaise: 10,
    actionSeq: 0,
    turnDeadline: null,
    players: [
      makePlayer(0, 'u1', 'shivam'),
      makePlayer(1),
      makePlayer(2),
      makePlayer(3),
      makePlayer(4),
      makePlayer(5),
    ],
    winners: [],
    version: 1,
    ...overrides,
  };
}

describe('tableLobbyData', () => {
  it('formats 6-char room codes as 3+3 and preserves non-6-char codes', () => {
    expect(formatRoomCode('763134')).toBe('763 134');
    expect(formatRoomCode('  ab12cd  ')).toBe('ab1 2cd');
    expect(formatRoomCode('XYZ')).toBe('XYZ');
    expect(formatRoomCode(null)).toBe('');
  });

  it('detects bot players by bot: userId prefix', () => {
    expect(isBotPlayer({ userId: 'bot:123' })).toBe(true);
    expect(isBotPlayer({ userId: 'user-1' })).toBe(false);
    expect(isBotPlayer({ userId: null })).toBe(false);
  });

  it('resolves stake preset label or falls back to Custom', () => {
    const t = makeTable();
    expect(getStakeLabel(t.config)).toBe('Low');
    expect(
      getStakeLabel({ smallBlind: 3, bigBlind: 7, buyIn: 450, maxSeats: 6, turnTimeMs: 20_000 }),
    ).toBe('Custom');
  });

  it('computes seat stepper bounds and shrinkBlocked flag', () => {
    expect(getSeatStepperState(6, 1)).toEqual({
      minSeats: 2,
      maxSeatsCap: 9,
      canDecrement: true,
      canIncrement: true,
      shrinkBlocked: false,
    });
    expect(getSeatStepperState(6, 6)).toEqual({
      minSeats: 6,
      maxSeatsCap: 9,
      canDecrement: false,
      canIncrement: true,
      shrinkBlocked: true,
    });
    expect(getSeatStepperState(2, 2)).toEqual({
      minSeats: 2,
      maxSeatsCap: 9,
      canDecrement: false,
      canIncrement: true,
      shrinkBlocked: false,
    });
    expect(getSeatStepperState(9, 4).canIncrement).toBe(false);
  });

  it('places hero seat at bottom-center (6 oclock) and spaces remaining seats', () => {
    const players = [
      makePlayer(0, 'u2', 'friend'),
      makePlayer(1),
      makePlayer(2, 'u1', 'shivam'),
      makePlayer(3),
      makePlayer(4),
      makePlayer(5),
    ];
    const coords = getLobbySeatCoords(players, 'u1');
    const hero = coords.find((c) => c.isHero);
    expect(hero?.seat).toBe(2);
    expect(hero?.leftPct).toBeCloseTo(50, 1);
    expect(hero?.topPct).toBeGreaterThan(75);
    const topSeat = coords.find((c) => c.seat === 5);
    expect(topSeat?.leftPct).toBeCloseTo(50, 1);
    expect(topSeat?.topPct).toBeLessThan(15);
  });


  it('keeps 6 and 9 seat boxes from overlapping on the desktop felt', () => {
    const boxW = 132;
    const boxH = 110;
    const stageW = 920;
    const stageH = 410;
    for (const n of [6, 9] as const) {
      const players = Array.from({ length: n }, (_, seat) =>
        makePlayer(seat, seat === 0 ? 'u1' : undefined, seat === 0 ? 'shivam' : undefined),
      );
      const coords = getLobbySeatCoords(players, 'u1');
      expect(coords).toHaveLength(n);
      for (let i = 0; i < n; i++) {
        const a = coords[i];
        const b = coords[(i + 1) % n];
        const dx = Math.abs((a.leftPct - b.leftPct) / 100) * stageW;
        const dy = Math.abs((a.topPct - b.topPct) / 100) * stageH;
        expect(dx >= boxW || dy >= boxH).toBe(true);
      }
    }
  });

  it('produces host and guest banner copy accurately', () => {
    const t = makeTable();
    expect(
      getLobbyBannerCopy({
        isHost: true,
        seatedCount: 1,
        maxSeats: 6,
        table: t,
        hostName: 'shivam',
        mySeat: 0,
      }),
    ).toEqual({
      title: '1 of 6 seated',
      subtitle: 'You need at least 2 players to start. Add bots or invite friends.',
      canStart: false,
    });

    expect(
      getLobbyBannerCopy({
        isHost: true,
        seatedCount: 4,
        maxSeats: 6,
        table: t,
        hostName: 'shivam',
        mySeat: 0,
      }).canStart,
    ).toBe(true);

    const guest = getLobbyBannerCopy({
      isHost: false,
      seatedCount: 4,
      maxSeats: 6,
      table: t,
      hostName: 'shivam',
      mySeat: 2,
    });
    expect(guest.title).toBe('Waiting for shivam to start');
    expect(guest.subtitle).toContain("you're in seat 3");
  });

  it('groups bot groups by admin labels', () => {
    const groups = [
      { id: 'station-crushers', name: 'Station Crushers', description: 'Calls light', labelId: 'groups' },
      { id: 'rounders', name: 'Rounders', description: 'Hero calls', labelId: 'movies' },
    ];
    const partitioned = groupBotGroups(groups, [
      { id: 'groups', name: 'Groups' },
      { id: 'movies', name: 'Movies' },
    ]);
    expect(partitioned.map((r) => r.label.name)).toEqual(['Groups', 'Movies']);
    expect(partitioned[0].groups[0].id).toBe('station-crushers');
    expect(partitioned[1].groups[0].id).toBe('rounders');
  });

  it('identifies bot difficulties and formats the countdown clock', () => {
    expect(isBotDifficulty('hard')).toBe(true);
    expect(isBotDifficulty('insane')).toBe(false);
    expect(START_COUNTDOWN_MS).toBe(3000);
    expect(countdownSecond(1_000 + 3000, 1_000)).toBe(3);
    expect(countdownSecond(1_000 + 2001, 1_000)).toBe(3);
    expect(countdownSecond(1_000 + 2000, 1_000)).toBe(2);
    expect(countdownSecond(1_000 + 1, 1_000)).toBe(1);
    expect(countdownSecond(1_000, 1_000)).toBe(0);
    expect(formatRemaining(42_000)).toBe('0:42');
    expect(formatRemaining(125_000)).toBe('2:05');
    expect(formatRemaining(-10)).toBe('0:00');
  });

  it('shows JUST JOINED only within the window after seatedAt', () => {
    const now = 50_000;
    expect(isJustJoined(now, now)).toBe(true);
    expect(isJustJoined(now - (JUST_JOINED_MS - 1), now)).toBe(true);
    expect(isJustJoined(now - JUST_JOINED_MS, now)).toBe(false);
    expect(isJustJoined(null, now)).toBe(false);
  });
});
