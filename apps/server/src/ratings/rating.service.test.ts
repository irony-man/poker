import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TournamentManager } from '../contests/tournament.js';
import { memoryHistoryStore } from '../history/history.store.js';
import { MemoryKv } from '../kv/kv.store.js';
import { RoomManager, type Room } from '../rooms/room.js';
import { RatingEngine, type RatedContest, type RatedHand } from './rating.service.js';
import { MemoryRatingStore } from './rating.store.js';

const settle = () => new Promise((r) => setTimeout(r, 20));

function hand(handId: string, tableId = 't1'): RatedHand {
  return {
    tableId,
    tableName: 'Cash',
    handId,
    bigBlind: 10,
    players: [
      { userId: 'a', net: 100 },
      { userId: 'b', net: -100 },
    ],
  };
}

describe('RatingEngine', () => {
  let engine: RatingEngine;
  beforeEach(() => {
    engine = new RatingEngine(new MemoryRatingStore());
  });

  it('starts everyone at a provisional 1500', async () => {
    expect(await engine.ratingFor('a')).toEqual({
      value: 1500,
      deviation: 350,
      provisional: true,
      ratedHands: 0,
      ratedContests: 0,
    });
  });

  it('applies an event once and groups hands from one table', async () => {
    await Promise.all([engine.recordHand(hand('h1')), engine.recordHand(hand('h1'))]);
    await engine.recordHand(hand('h2'));
    const { rating, history } = await engine.overview('a');
    expect(rating.ratedHands).toBe(2);
    expect(rating.value).toBeGreaterThan(1500);
    expect((await engine.ratingFor('b')).value).toBeLessThan(1500);
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({ source: 'hand', count: 2, ratingBefore: 1500, ratingAfter: rating.value });
  });

  it('purges a deleted user', async () => {
    await engine.recordHand(hand('h1'));
    await engine.purgeUser('a');
    expect((await engine.overview('a')).history).toEqual([]);
    expect((await engine.ratingFor('a')).ratedHands).toBe(0);
  });
});

describe('rating hooks', () => {
  let rooms: RoomManager;
  let hands: RatedHand[];

  beforeEach(() => {
    rooms = new RoomManager(new MemoryKv(), memoryHistoryStore());
    hands = [];
    rooms.setHandRatingHook((h) => hands.push(h));
  });

  afterEach(async () => {
    await rooms.shutdownAll();
  });

  async function table(playMoney = false): Promise<Room> {
    const meta = rooms.create({
      name: 'Cash',
      hostUserId: 'u1',
      isPrivate: true,
      playMoney,
      config: { maxSeats: 6, smallBlind: 5, bigBlind: 10, buyIn: 1000, turnTimeMs: 20_000 },
    });
    const room = rooms.get(meta.id)!;
    expect((await room.sit('u1', 'alice', 0, 1000)).ok).toBe(true);
    expect((await room.sit('u2', 'bob', 1, 1000)).ok).toBe(true);
    (room as unknown as { dealHand(): unknown }).dealHand();
    expect(room.state.street).toBe('preflop');
    return room;
  }

  it('counts the loss of a player who leaves mid-hand', async () => {
    const room = await table();
    const committed = room.state.players[1]!.committed;
    expect(committed).toBeGreaterThan(0);
    room.leave('u2');
    await settle();
    expect(hands).toHaveLength(1);
    const nets = Object.fromEntries(hands[0]!.players.map((p) => [p.userId, p.net]));
    expect(nets).toEqual({ u1: committed, u2: -committed });
  });

  it('rates tables that used to be play-money', async () => {
    const room = await table(true);
    room.leave('u2');
    await settle();
    expect(hands).toHaveLength(1);
  });

  it('rates a finished contest and stores the change on placements', async () => {
    const engine = new RatingEngine(new MemoryRatingStore());
    const tournaments = new TournamentManager(rooms);
    const seen: RatedContest[] = [];
    tournaments.setRatingHook((c) => {
      seen.push(c);
      return engine.recordContest(c);
    });
    const created = await tournaments.create({
      name: 'SNG',
      mode: 'chips',
      hostUserId: 'host',
      hostName: 'Host',
      fieldSize: 3,
      startingStack: 500,
      smallBlind: 5,
      bigBlind: 10,
      turnTimeMs: 20_000,
      botCount: 0,
      isPrivate: true,
      autoStart: false,
    });
    await tournaments.register(created.id, 'p2', 'P2');
    await tournaments.register(created.id, 'p3', 'P3');
    const started = await tournaments.start(created.id, 'host');
    const room = rooms.get(started.contest!.tableId!)!;
    room.state.handId = 'h1';
    room.state.street = 'payout';
    for (const p of room.state.players) {
      if (p.userId) p.stack = p.userId === 'host' ? 1500 : 0;
    }
    await (room as unknown as { afterStateChange(): Promise<void> }).afterStateChange();
    await settle();

    expect(hands).toHaveLength(0);
    expect(seen).toHaveLength(1);
    const ties = seen[0]!.finishes.filter((f) => f.userId !== 'host').map((f) => f.tieKey);
    expect(ties[0]).toBeTruthy();
    expect(ties[0]).toBe(ties[1]);
    const winner = tournaments.get(created.id)!.placements.find((p) => p.userId === 'host')!;
    expect(winner.ratingBefore).toBe(1500);
    expect(winner.ratingAfter).toBeGreaterThan(1500);
  });
});
